import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type * as k8s from '@kubernetes/client-node';
import {
  AiDiagnosticChatMessage,
  AiDiagnosticsSettings,
  AiProviderModelInfo,
  AiProviderType,
  PodDiagnosticReport,
} from '@/shared/types/dashboard.types';
import {
  diagnosePodResource,
  fetchPodLogsContent,
  fetchResourceYamlContent,
  getClusterApiClients,
} from './k8s-client';
import { readKubeSecretKey, writeKubeSecretKey } from './k8s-secret-vault';

const VAULT_DIR = path.join(process.cwd(), '.nextkube');
const LOCAL_AI_CONFIG_PATH = path.join(VAULT_DIR, 'ai-config.json');
const KUBE_SECRET_KEY = 'ai-config.json';
const LLM_TIMEOUT_MS = 60000;
const LLM_PING_TIMEOUT_MS = 30000;

function logAi(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, unknown> = {}
) {
  const safeMeta = Object.fromEntries(
    Object.entries(meta).filter(([k, v]) => {
      const lower = k.toLowerCase();
      return v !== undefined && !lower.includes('key') && !lower.includes('token') && !lower.includes('secret');
    })
  );
  const line = `[NextKube][AI] ${new Date().toISOString()} ${event} ${JSON.stringify(safeMeta)}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

function formatFetchError(err: any, timeoutMs: number): string {
  if (err?.name === 'AbortError') {
    return `Timed out after ${Math.round(timeoutMs / 1000)}s waiting for LLM response.`;
  }
  const causeMsg = err?.cause?.code || err?.cause?.message;
  if (causeMsg && !String(err?.message || '').includes(String(causeMsg))) {
    return `${err?.message || 'Fetch error'} (${causeMsg})`;
  }
  return err?.message || String(err);
}

function getSafeHost(urlStr: string): string {
  try {
    return new URL(urlStr).host;
  } catch {
    return urlStr;
  }
}

const READ_ONLY_NOTICE =
  'Strictly Read-Only Mode: NextKube AI inspects live cluster state, events, and logs only. It cannot edit, apply, restart, scale, or exec into cluster resources.';

interface StoredAiConfig {
  enabled: boolean;
  provider: AiProviderType;
  model: string;
  baseUrl?: string;
  apiKeyEncrypted?: string;
  updatedAt?: string;
}

export interface SaveAiSettingsInput {
  enabled: boolean;
  provider: AiProviderType;
  model: string;
  baseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
}

export interface LlmDiagnosticPayload {
  severity?: 'critical' | 'warning' | 'info';
  rootCause?: string;
  explanation?: string;
  keyFindings?: string[];
  recommendedSteps?: string[];
  readOnlyCommands?: string[];
  advisoryYaml?: string;
  fixDescription?: string;
}

const DEFAULT_MODELS: Record<AiProviderType, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  gemini: 'gemini-2.0-flash',
  'openai-compatible': 'llama-3.1-8b-instruct',
};

function getEncryptionSecret(): string {
  if (process.env.NEXTKUBE_ENCRYPTION_KEY) return process.env.NEXTKUBE_ENCRYPTION_KEY;
  if (process.env.NEXTKUBE_AUTH_SECRET) return process.env.NEXTKUBE_AUTH_SECRET;
  try {
    const envPath = path.join(process.cwd(), '.env.local');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf-8');
      const match = content.match(/^NEXTKUBE_AUTH_SECRET=(.+)$/m);
      if (match?.[1]) return match[1].trim();
    }
  } catch {
    // Non-fatal
  }
  return 'nextkube-default-cluster-vault-secret-key-32chars!';
}

function getDerivedKey(): Buffer {
  return crypto.scryptSync(getEncryptionSecret(), 'nextkube-ai-vault-salt-v1', 32);
}

function encryptApiKey(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getDerivedKey(), iv);
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${tag}:${encrypted}`;
}

function decryptApiKey(cipherText: string): string {
  const parts = cipherText.split(':');
  if (parts.length !== 3) {
    throw new Error('Corrupted AI credential vault payload.');
  }
  const [ivHex, tagHex, encrypted] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getDerivedKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}••••`;
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

async function readStoredAiConfig(): Promise<StoredAiConfig | null> {
  const fromKube = await readKubeSecretKey(KUBE_SECRET_KEY);
  if (fromKube) {
    try {
      return JSON.parse(fromKube) as StoredAiConfig;
    } catch {
      // Fall through to local file
    }
  }

  try {
    if (fs.existsSync(LOCAL_AI_CONFIG_PATH)) {
      const raw = fs.readFileSync(LOCAL_AI_CONFIG_PATH, 'utf-8');
      return JSON.parse(raw) as StoredAiConfig;
    }
  } catch {
    // Ignore local read error
  }
  return null;
}

async function writeStoredAiConfig(cfg: StoredAiConfig): Promise<void> {
  const serialized = JSON.stringify(cfg, null, 2);
  const persistedInKube = await writeKubeSecretKey(KUBE_SECRET_KEY, serialized);
  if (persistedInKube) return;

  if (!fs.existsSync(VAULT_DIR)) {
    fs.mkdirSync(VAULT_DIR, { recursive: true });
  }
  fs.writeFileSync(LOCAL_AI_CONFIG_PATH, serialized, { mode: 0o600 });
}

export async function getSanitizedAiSettings(): Promise<AiDiagnosticsSettings> {
  const stored = await readStoredAiConfig();
  if (!stored) {
    return {
      enabled: true,
      provider: 'gemini',
      model: DEFAULT_MODELS.gemini,
      baseUrl: '',
      hasApiKey: false,
      readOnlyEnforced: true,
    };
  }

  let apiKeyPreview: string | undefined;
  if (stored.apiKeyEncrypted) {
    try {
      apiKeyPreview = maskApiKey(decryptApiKey(stored.apiKeyEncrypted));
    } catch {
      apiKeyPreview = '••••';
    }
  }

  const provider: AiProviderType = stored.provider || 'gemini';
  return {
    enabled: true,
    provider,
    model: stored.model || DEFAULT_MODELS[provider],
    baseUrl: stored.baseUrl || '',
    hasApiKey: Boolean(stored.apiKeyEncrypted),
    apiKeyPreview,
    readOnlyEnforced: true,
    updatedAt: stored.updatedAt,
  };
}

export async function saveAiSettings(input: SaveAiSettingsInput): Promise<AiDiagnosticsSettings> {
  const existing = await readStoredAiConfig();
  const provider: AiProviderType = input.provider || existing?.provider || 'gemini';
  const model = input.model?.trim() || existing?.model || DEFAULT_MODELS[provider];

  let apiKeyEncrypted = existing?.apiKeyEncrypted;
  if (input.clearApiKey) {
    apiKeyEncrypted = undefined;
  } else if (input.apiKey && input.apiKey.trim()) {
    apiKeyEncrypted = encryptApiKey(input.apiKey.trim());
  }

  const next: StoredAiConfig = {
    enabled: true,
    provider,
    model,
    baseUrl: input.baseUrl !== undefined ? input.baseUrl.trim() : existing?.baseUrl || '',
    apiKeyEncrypted,
    updatedAt: new Date().toISOString(),
  };

  await writeStoredAiConfig(next);
  logAi('info', 'settings.saved', {
    provider,
    model,
    hasApiKey: Boolean(apiKeyEncrypted),
    customBaseUrl: Boolean(next.baseUrl),
  });
  return getSanitizedAiSettings();
}

export async function deleteAiSettings(): Promise<AiDiagnosticsSettings> {
  const existing = await readStoredAiConfig();
  const provider: AiProviderType = existing?.provider || 'gemini';
  const next: StoredAiConfig = {
    enabled: true,
    provider,
    model: existing?.model || DEFAULT_MODELS[provider],
    baseUrl: existing?.baseUrl || '',
    apiKeyEncrypted: undefined,
    updatedAt: new Date().toISOString(),
  };
  await writeStoredAiConfig(next);
  logAi('info', 'settings.deleted', { provider });
  return getSanitizedAiSettings();
}

function redactSensitiveText(input: string): string {
  if (!input) return input;
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer <REDACTED>')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '<REDACTED_JWT>')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '<REDACTED_PRIVATE_KEY>')
    .replace(
      /((?:PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|ACCESS_KEY|PRIVATE_KEY|CREDENTIALS)\s*[:=]\s*)(["']?)[^\s"'\n]{4,}\2/gi,
      '$1<REDACTED>'
    );
}

function extractJsonBlock(rawText: string): LlmDiagnosticPayload {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonText =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(jsonText) as LlmDiagnosticPayload;
}

const STRICT_READ_ONLY_SYSTEM_PROMPT = `You are NextKube Read-Only Kubernetes SRE Diagnostician.
STRICT SECURITY POLICY:
- You are strictly READ-ONLY. Never claim you applied, patched, restarted, deleted, scaled, or executed any command against the cluster.
- Only analyze the provided cluster telemetry, Kubernetes events, container states, and redacted log snippets.
- Provide concise, accurate root-cause analysis and read-only inspection commands (kubectl get/describe/logs/top/events) plus optional advisory YAML snippets labeled strictly for operator review.

Return ONLY a valid JSON object matching this schema:
{
  "severity": "critical" | "warning" | "info",
  "rootCause": "Short headline (max 12 words)",
  "explanation": "Clear 2-4 sentence technical explanation grounded strictly in the observed telemetry.",
  "keyFindings": ["Observed fact 1", "Observed fact 2"],
  "recommendedSteps": ["Human operator verification step 1", "Step 2"],
  "readOnlyCommands": ["kubectl describe ...", "kubectl logs ..."],
  "fixDescription": "Advisory remediation guidance for the operator (never applied automatically)",
  "advisoryYaml": "Optional advisory YAML snippet for operator review (empty string if none needed)"
}`;

async function invokeLlmRaw(
  cfg: { provider: AiProviderType; model: string; baseUrl?: string; apiKey: string },
  systemPrompt: string,
  userPrompt: string,
  opts?: { timeoutMs?: number; isPing?: boolean }
): Promise<string> {
  const timeoutMs = opts?.timeoutMs || LLM_TIMEOUT_MS;
  const isPing = Boolean(opts?.isPing);
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (cfg.provider === 'openai' || cfg.provider === 'openai-compatible') {
      const baseUrl =
        cfg.provider === 'openai'
          ? (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
          : (cfg.baseUrl || '').replace(/\/+$/, '');
      if (!baseUrl) {
        throw new Error('Base URL is required for OpenAI-Compatible endpoints.');
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (cfg.apiKey) {
        headers.Authorization = `Bearer ${cfg.apiKey}`;
      }

      const isReasoningModel = /^(o[134]|gpt-5)/i.test(cfg.model.trim());
      logAi('info', 'llm.request.start', {
        provider: cfg.provider,
        model: cfg.model,
        host: getSafeHost(baseUrl),
        isPing,
      });

      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: cfg.model,
          ...(!isReasoningModel ? { temperature: isPing ? 0 : 0.1 } : {}),
          ...(isPing ? { max_completion_tokens: 128 } : {}),
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          ...(cfg.provider === 'openai' && !isPing ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      const json: any = await res.json().catch(() => ({}));
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const msg = json?.error?.message || `LLM HTTP ${res.status}`;
        logAi('warn', 'llm.request.failed', {
          provider: cfg.provider,
          model: cfg.model,
          status: res.status,
          latencyMs,
          error: msg,
        });
        throw new Error(msg);
      }
      const content = json?.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('Empty completion from OpenAI provider.');
      }
      logAi('info', 'llm.request.ok', {
        provider: cfg.provider,
        model: cfg.model,
        status: res.status,
        latencyMs,
        isPing,
      });
      return String(content);
    }

    if (cfg.provider === 'anthropic') {
      const endpoint = (cfg.baseUrl || 'https://api.anthropic.com').replace(/\/+$/, '');
      logAi('info', 'llm.request.start', {
        provider: cfg.provider,
        model: cfg.model,
        host: getSafeHost(endpoint),
        isPing,
      });
      const res = await fetch(`${endpoint}/v1/messages`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: isPing ? 64 : 1500,
          temperature: isPing ? 0 : 0.1,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      const json: any = await res.json().catch(() => ({}));
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const msg = json?.error?.message || `Anthropic HTTP ${res.status}`;
        logAi('warn', 'llm.request.failed', {
          provider: cfg.provider,
          model: cfg.model,
          status: res.status,
          latencyMs,
          error: msg,
        });
        throw new Error(msg);
      }
      const textBlock = Array.isArray(json?.content)
        ? json.content.find((b: any) => b.type === 'text')?.text
        : '';
      if (!textBlock) throw new Error('Empty response from Anthropic API.');
      logAi('info', 'llm.request.ok', {
        provider: cfg.provider,
        model: cfg.model,
        status: res.status,
        latencyMs,
        isPing,
      });
      return String(textBlock);
    }

    // Google Gemini API
    const modelId = cfg.model.replace(/^models\//, '');
    const endpointBase = (cfg.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
    logAi('info', 'llm.request.start', {
      provider: cfg.provider,
      model: modelId,
      host: getSafeHost(endpointBase),
      isPing,
    });
    const res = await fetch(
      `${endpointBase}/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isPing ? {} : { systemInstruction: { parts: [{ text: systemPrompt }] } }),
          contents: [
            {
              role: 'user',
              parts: [{ text: isPing ? `${systemPrompt}\n\n${userPrompt}` : userPrompt }],
            },
          ],
          generationConfig: {
            temperature: isPing ? 0 : 0.1,
            ...(isPing ? { maxOutputTokens: 256 } : { responseMimeType: 'application/json' }),
          },
        }),
      }
    );
    const json: any = await res.json().catch(() => ({}));
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      const msg = json?.error?.message || `Gemini HTTP ${res.status}`;
      logAi('warn', 'llm.request.failed', {
        provider: cfg.provider,
        model: modelId,
        status: res.status,
        latencyMs,
        error: msg,
      });
      throw new Error(msg);
    }

    const candidate = json?.candidates?.[0];
    const parts: any[] = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const nonThoughtText = parts
      .filter((p) => !p?.thought && typeof p?.text === 'string')
      .map((p) => p.text)
      .join('');
    const anyText = parts
      .filter((p) => typeof p?.text === 'string')
      .map((p) => p.text)
      .join('');
    const text = nonThoughtText || anyText;

    const finishReason = candidate?.finishReason;
    if (!text) {
      if (isPing && (finishReason === 'STOP' || finishReason === 'MAX_TOKENS')) {
        logAi('info', 'llm.request.ok', {
          provider: cfg.provider,
          model: modelId,
          status: res.status,
          latencyMs,
          finishReason,
          isPing,
        });
        return 'OK';
      }
      const blockReason = json?.promptFeedback?.blockReason;
      const reasonMsg = blockReason
        ? `Gemini blocked prompt (${blockReason})`
        : finishReason
        ? `Gemini returned empty text (finishReason: ${finishReason})`
        : 'Empty response from Gemini API.';
      logAi('warn', 'llm.request.empty', {
        provider: cfg.provider,
        model: modelId,
        status: res.status,
        latencyMs,
        finishReason,
        blockReason,
      });
      throw new Error(reasonMsg);
    }

    logAi('info', 'llm.request.ok', {
      provider: cfg.provider,
      model: modelId,
      status: res.status,
      latencyMs,
      finishReason,
      isPing,
    });
    return String(text);
  } catch (err: any) {
    const latencyMs = Date.now() - startedAt;
    const formatted = formatFetchError(err, timeoutMs);
    logAi('error', 'llm.request.error', {
      provider: cfg.provider,
      model: cfg.model,
      latencyMs,
      isPing,
      error: formatted,
    });
    throw new Error(formatted);
  } finally {
    clearTimeout(timer);
  }
}

async function invokeLlmChatRaw(
  cfg: { provider: AiProviderType; model: string; baseUrl?: string; apiKey: string },
  systemPrompt: string,
  messages: AiDiagnosticChatMessage[]
): Promise<string> {
  const timeoutMs = LLM_TIMEOUT_MS;
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (cfg.provider === 'openai' || cfg.provider === 'openai-compatible') {
      const baseUrl =
        cfg.provider === 'openai'
          ? (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
          : (cfg.baseUrl || '').replace(/\/+$/, '');
      if (!baseUrl) {
        throw new Error('Base URL is required for OpenAI-Compatible endpoints.');
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
      const isReasoningModel = /^(o[134]|gpt-5)/i.test(cfg.model.trim());

      logAi('info', 'chat.request.start', {
        provider: cfg.provider,
        model: cfg.model,
        host: getSafeHost(baseUrl),
        turns: messages.length,
      });

      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: cfg.model,
          ...(!isReasoningModel ? { temperature: 0.2 } : {}),
          messages: [
            { role: 'system', content: systemPrompt },
            ...messages.map((m) => ({ role: m.role, content: m.content })),
          ],
        }),
      });
      const json: any = await res.json().catch(() => ({}));
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const msg = json?.error?.message || `LLM HTTP ${res.status}`;
        logAi('warn', 'chat.request.failed', { provider: cfg.provider, model: cfg.model, status: res.status, latencyMs, error: msg });
        throw new Error(msg);
      }
      const content = json?.choices?.[0]?.message?.content;
      if (!content) throw new Error('Empty chat completion from provider.');
      logAi('info', 'chat.request.ok', { provider: cfg.provider, model: cfg.model, status: res.status, latencyMs });
      return String(content);
    }

    if (cfg.provider === 'anthropic') {
      const endpoint = (cfg.baseUrl || 'https://api.anthropic.com').replace(/\/+$/, '');
      logAi('info', 'chat.request.start', {
        provider: cfg.provider,
        model: cfg.model,
        host: getSafeHost(endpoint),
        turns: messages.length,
      });
      const res = await fetch(`${endpoint}/v1/messages`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: 1800,
          temperature: 0.2,
          system: systemPrompt,
          messages: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const json: any = await res.json().catch(() => ({}));
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const msg = json?.error?.message || `Anthropic HTTP ${res.status}`;
        logAi('warn', 'chat.request.failed', { provider: cfg.provider, model: cfg.model, status: res.status, latencyMs, error: msg });
        throw new Error(msg);
      }
      const textBlock = Array.isArray(json?.content)
        ? json.content.find((b: any) => b.type === 'text')?.text
        : '';
      if (!textBlock) throw new Error('Empty chat response from Anthropic API.');
      logAi('info', 'chat.request.ok', { provider: cfg.provider, model: cfg.model, status: res.status, latencyMs });
      return String(textBlock);
    }

    // Google Gemini API
    const modelId = cfg.model.replace(/^models\//, '');
    const endpointBase = (cfg.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
    logAi('info', 'chat.request.start', {
      provider: cfg.provider,
      model: modelId,
      host: getSafeHost(endpointBase),
      turns: messages.length,
    });
    const res = await fetch(
      `${endpointBase}/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2048,
          },
        }),
      }
    );
    const json: any = await res.json().catch(() => ({}));
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      const msg = json?.error?.message || `Gemini HTTP ${res.status}`;
      logAi('warn', 'chat.request.failed', { provider: cfg.provider, model: modelId, status: res.status, latencyMs, error: msg });
      throw new Error(msg);
    }
    const candidate = json?.candidates?.[0];
    const parts: any[] = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const nonThoughtText = parts
      .filter((p) => !p?.thought && typeof p?.text === 'string')
      .map((p) => p.text)
      .join('');
    const anyText = parts
      .filter((p) => typeof p?.text === 'string')
      .map((p) => p.text)
      .join('');
    const text = nonThoughtText || anyText;
    if (!text) {
      throw new Error(
        candidate?.finishReason
          ? `Gemini returned empty reply (${candidate.finishReason})`
          : 'Empty chat response from Gemini API.'
      );
    }
    logAi('info', 'chat.request.ok', { provider: cfg.provider, model: modelId, status: res.status, latencyMs });
    return String(text);
  } catch (err: any) {
    const latencyMs = Date.now() - startedAt;
    const formatted = formatFetchError(err, timeoutMs);
    logAi('error', 'chat.request.error', {
      provider: cfg.provider,
      model: cfg.model,
      latencyMs,
      error: formatted,
    });
    throw new Error(formatted);
  } finally {
    clearTimeout(timer);
  }
}

async function resolveActiveLlmConfig(): Promise<{
  enabled: boolean;
  provider: AiProviderType;
  model: string;
  baseUrl?: string;
  apiKey?: string;
} | null> {
  const stored = await readStoredAiConfig();
  if (!stored) return null;

  let apiKey = '';
  if (stored.apiKeyEncrypted) {
    apiKey = decryptApiKey(stored.apiKeyEncrypted);
  }
  if (!apiKey && stored.provider !== 'openai-compatible') {
    return null;
  }
  if (stored.provider === 'openai-compatible' && !stored.baseUrl?.trim()) {
    return null;
  }

  return {
    enabled: true,
    provider: stored.provider || 'gemini',
    model: stored.model || DEFAULT_MODELS[stored.provider || 'gemini'],
    baseUrl: stored.baseUrl,
    apiKey,
  };
}

function geminiModelRank(id: string): number {
  const lower = id.toLowerCase();
  if (lower === 'gemini-2.5-flash') return 1;
  if (lower === 'gemini-2.5-pro') return 2;
  if (lower === 'gemini-2.0-flash') return 3;
  if (lower.startsWith('gemini-2.5-flash') && !lower.includes('preview') && !lower.includes('exp')) return 4;
  if (lower.startsWith('gemini-2.5-') && !lower.includes('exp')) return 5;
  if (lower.startsWith('gemini-2.0-flash') && !lower.includes('exp')) return 6;
  if (lower.startsWith('gemini-2.0-') && !lower.includes('exp')) return 7;
  if (lower.startsWith('gemini-1.5-')) return 8;
  if (lower.startsWith('gemini-') && !lower.includes('exp') && !lower.includes('hydrogen')) return 9;
  if (lower.startsWith('gemini-')) return 15;
  return 25;
}

export async function listProviderModels(input: {
  provider: AiProviderType;
  apiKey?: string;
  baseUrl?: string;
}): Promise<{ success: boolean; models: AiProviderModelInfo[]; error?: string }> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    let resolvedKey = input.apiKey?.trim() || '';
    if (!resolvedKey) {
      const stored = await readStoredAiConfig();
      if (stored?.apiKeyEncrypted) {
        resolvedKey = decryptApiKey(stored.apiKeyEncrypted);
      }
    }

    if (!resolvedKey && input.provider !== 'openai-compatible') {
      return {
        success: false,
        models: [],
        error: 'Enter or save an API key first to list available models.',
      };
    }

    if (input.provider === 'gemini') {
      const endpointBase = (input.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
      logAi('info', 'models.list.start', { provider: 'gemini', host: getSafeHost(endpointBase) });
      const res = await fetch(
        `${endpointBase}/v1beta/models?key=${encodeURIComponent(resolvedKey)}&pageSize=100`,
        { signal: controller.signal }
      );
      const json: any = await res.json().catch(() => ({}));
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const msg = json?.error?.message || `Gemini API returned HTTP ${res.status}`;
        logAi('warn', 'models.list.failed', { provider: 'gemini', status: res.status, latencyMs, error: msg });
        return { success: false, models: [], error: msg };
      }
      const rawModels: any[] = Array.isArray(json?.models) ? json.models : [];
      const models: AiProviderModelInfo[] = rawModels
        .filter((m) => {
          const methods: string[] = Array.isArray(m?.supportedGenerationMethods)
            ? m.supportedGenerationMethods
            : [];
          const name = String(m?.name || '').toLowerCase();
          return (
            methods.includes('generateContent') &&
            !name.includes('embedding') &&
            !name.includes('imagen') &&
            !name.includes('veo') &&
            !name.includes('aqa') &&
            !name.includes('tts') &&
            !name.includes('robotics') &&
            !name.includes('computer-use') &&
            !name.includes('deep-research') &&
            !name.includes('native-audio') &&
            !name.includes('nano-banana')
          );
        })
        .map((m) => {
          const id = String(m.name || '').replace(/^models\//, '');
          return {
            id,
            displayName: String(m.displayName || id),
            description: m.description ? String(m.description) : undefined,
            inputTokenLimit: typeof m.inputTokenLimit === 'number' ? m.inputTokenLimit : undefined,
          };
        })
        .sort((a, b) => {
          const diff = geminiModelRank(a.id) - geminiModelRank(b.id);
          return diff !== 0 ? diff : b.id.localeCompare(a.id);
        });

      logAi('info', 'models.list.ok', { provider: 'gemini', count: models.length, latencyMs });
      return { success: true, models };
    }

    if (input.provider === 'anthropic') {
      const endpointBase = (input.baseUrl || 'https://api.anthropic.com').replace(/\/+$/, '');
      logAi('info', 'models.list.start', { provider: 'anthropic', host: getSafeHost(endpointBase) });
      const res = await fetch(`${endpointBase}/v1/models?limit=100`, {
        signal: controller.signal,
        headers: {
          'x-api-key': resolvedKey,
          'anthropic-version': '2023-06-01',
        },
      });
      const json: any = await res.json().catch(() => ({}));
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const msg = json?.error?.message || `Anthropic API returned HTTP ${res.status}`;
        logAi('warn', 'models.list.failed', { provider: 'anthropic', status: res.status, latencyMs, error: msg });
        return { success: false, models: [], error: msg };
      }
      const data: any[] = Array.isArray(json?.data) ? json.data : [];
      const models: AiProviderModelInfo[] = data
        .map((m) => ({
          id: String(m.id || ''),
          displayName: String(m.display_name || m.id || ''),
        }))
        .filter((m) => Boolean(m.id))
        .sort((a, b) => b.id.localeCompare(a.id));
      logAi('info', 'models.list.ok', { provider: 'anthropic', count: models.length, latencyMs });
      return { success: true, models };
    }

    // OpenAI & OpenAI-Compatible
    const endpointBase =
      input.provider === 'openai'
        ? (input.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
        : (input.baseUrl || '').replace(/\/+$/, '');
    if (!endpointBase) {
      return {
        success: false,
        models: [],
        error: 'Base URL is required for OpenAI-Compatible endpoints.',
      };
    }

    logAi('info', 'models.list.start', { provider: input.provider, host: getSafeHost(endpointBase) });
    const headers: Record<string, string> = {};
    if (resolvedKey) {
      headers.Authorization = `Bearer ${resolvedKey}`;
    }

    const res = await fetch(`${endpointBase}/models`, {
      signal: controller.signal,
      headers,
    });
    const json: any = await res.json().catch(() => ({}));
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      const msg = json?.error?.message || `Provider returned HTTP ${res.status}`;
      logAi('warn', 'models.list.failed', { provider: input.provider, status: res.status, latencyMs, error: msg });
      return { success: false, models: [], error: msg };
    }
    const rawList: any[] = Array.isArray(json?.data) ? json.data : [];
    const models: AiProviderModelInfo[] = rawList
      .map((m) => ({
        id: String(m.id || ''),
        displayName: String(m.id || ''),
      }))
      .filter((m) => {
        if (!m.id) return false;
        if (input.provider === 'openai-compatible') return true;
        const lower = m.id.toLowerCase();
        const isChatFamily =
          lower.startsWith('gpt-') ||
          lower.startsWith('o1') ||
          lower.startsWith('o3') ||
          lower.startsWith('o4') ||
          lower.startsWith('chatgpt-');
        const isExcluded =
          lower.includes('realtime') ||
          lower.includes('audio') ||
          lower.includes('tts') ||
          lower.includes('whisper') ||
          lower.includes('transcribe') ||
          lower.includes('image') ||
          lower.includes('dall-e') ||
          lower.includes('embedding') ||
          lower.includes('moderation');
        return isChatFamily && !isExcluded;
      })
      .sort((a, b) => b.id.localeCompare(a.id));

    logAi('info', 'models.list.ok', { provider: input.provider, count: models.length, latencyMs });
    return { success: true, models };
  } catch (err: any) {
    const latencyMs = Date.now() - startedAt;
    const msg = formatFetchError(err, 15000);
    logAi('error', 'models.list.error', { provider: input.provider, latencyMs, error: msg });
    return { success: false, models: [], error: msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function testAiConnection(input: {
  provider: AiProviderType;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}): Promise<{ success: boolean; latencyMs: number; model: string; error?: string }> {
  const startedAt = Date.now();
  try {
    let resolvedKey = input.apiKey?.trim() || '';
    if (!resolvedKey) {
      const stored = await readStoredAiConfig();
      if (stored?.apiKeyEncrypted) {
        resolvedKey = decryptApiKey(stored.apiKeyEncrypted);
      }
    }

    if (!resolvedKey && input.provider !== 'openai-compatible') {
      return {
        success: false,
        latencyMs: Date.now() - startedAt,
        model: input.model,
        error: 'No API token supplied or saved for this provider.',
      };
    }

    const model = input.model?.trim() || DEFAULT_MODELS[input.provider];
    await invokeLlmRaw(
      {
        provider: input.provider,
        model,
        baseUrl: input.baseUrl?.trim(),
        apiKey: resolvedKey,
      },
      'Health check. Reply briefly.',
      'Reply with OK.',
      { timeoutMs: LLM_PING_TIMEOUT_MS, isPing: true }
    );

    const latencyMs = Date.now() - startedAt;
    logAi('info', 'connection.test.ok', { provider: input.provider, model, latencyMs });
    return {
      success: true,
      latencyMs,
      model,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startedAt;
    const msg = formatFetchError(err, LLM_PING_TIMEOUT_MS);
    logAi('warn', 'connection.test.failed', {
      provider: input.provider,
      model: input.model,
      latencyMs,
      error: msg,
    });
    return {
      success: false,
      latencyMs,
      model: input.model,
      error: msg,
    };
  }
}

async function callReadOnlyLlm(telemetryContext: string): Promise<{
  configured: boolean;
  payload?: LlmDiagnosticPayload;
  provider?: AiProviderType;
  model?: string;
  error?: string;
}> {
  const cfg = await resolveActiveLlmConfig();
  if (!cfg) {
    return { configured: false };
  }

  try {
    const raw = await invokeLlmRaw(
      {
        provider: cfg.provider,
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        apiKey: cfg.apiKey || '',
      },
      STRICT_READ_ONLY_SYSTEM_PROMPT,
      redactSensitiveText(telemetryContext)
    );
    const parsed = extractJsonBlock(raw);
    return {
      configured: true,
      payload: parsed,
      provider: cfg.provider,
      model: cfg.model,
    };
  } catch (err: any) {
    return {
      configured: true,
      provider: cfg.provider,
      model: cfg.model,
      error:
        err?.name === 'AbortError'
          ? `LLM request timed out after 25s (${cfg.provider}/${cfg.model}).`
          : err?.message || String(err),
    };
  }
}

function summarizeEvents(
  events: k8s.CoreV1Event[],
  limit = 12
): NonNullable<PodDiagnosticReport['eventsSummary']> {
  return [...events]
    .sort((a, b) => {
      const ta = new Date(a.lastTimestamp || a.eventTime || a.metadata?.creationTimestamp || 0).getTime();
      const tb = new Date(b.lastTimestamp || b.eventTime || b.metadata?.creationTimestamp || 0).getTime();
      return tb - ta;
    })
    .slice(0, limit)
    .map((ev) => ({
      type: ev.type || 'Normal',
      reason: ev.reason || 'Event',
      message: redactSensitiveText(ev.message || ''),
      count: ev.count,
      involvedObject: ev.involvedObject
        ? `${ev.involvedObject.kind || 'Resource'}/${ev.involvedObject.name || ''}`
        : undefined,
      lastTimestamp:
        (ev.lastTimestamp as unknown as string) ||
        (ev.eventTime as unknown as string) ||
        (ev.metadata?.creationTimestamp as unknown as string) ||
        undefined,
    }));
}

function mergeLlmIntoReport(
  base: PodDiagnosticReport,
  llmRes: Awaited<ReturnType<typeof callReadOnlyLlm>>
): PodDiagnosticReport {
  if (!llmRes.configured) {
    return {
      ...base,
      severity: 'info',
      analysisEngine: 'unconfigured',
      requiresConfiguration: true,
      rootCause: 'LLM Provider Not Configured',
      explanation:
        'Configure your Google Gemini, OpenAI, Anthropic, or OpenAI-Compatible API key in Settings -> AI Diagnostics (LLM) to diagnose live cluster telemetry.',
      readOnlyNotice: READ_ONLY_NOTICE,
      keyFindings: [],
      recommendedSteps: [
        'Open Settings -> AI Diagnostics (LLM) and paste your provider API key.',
        'Select an available model for your subscription tier and click Save AI Settings.',
      ],
      suggestedFix: {
        description: 'No LLM API key configured yet.',
        actionType: 'none',
        targetWorkload: base.suggestedFix?.targetWorkload,
      },
    };
  }

  const payload = llmRes.payload;
  if (!payload) {
    const errText = llmRes.error || 'Configured LLM provider did not return a valid diagnostic JSON payload.';
    return {
      ...base,
      severity: 'warning',
      analysisEngine: 'error',
      providerName: llmRes.provider,
      modelName: llmRes.model,
      llmError: errText,
      rootCause: 'LLM Diagnosis Request Failed',
      explanation: errText,
      readOnlyNotice: READ_ONLY_NOTICE,
      suggestedFix: {
        description: 'Verify your LLM API token, model availability, or quota in Settings -> AI Diagnostics (LLM).',
        actionType: 'none',
        targetWorkload: base.suggestedFix?.targetWorkload,
      },
    };
  }

  return {
    ...base,
    severity:
      payload.severity === 'critical' || payload.severity === 'warning' || payload.severity === 'info'
        ? payload.severity
        : base.severity,
    rootCause: payload.rootCause?.trim() || base.rootCause,
    explanation: payload.explanation?.trim() || base.explanation,
    analysisEngine: 'llm',
    requiresConfiguration: false,
    providerName: llmRes.provider,
    modelName: llmRes.model,
    readOnlyNotice: READ_ONLY_NOTICE,
    keyFindings:
      Array.isArray(payload.keyFindings) && payload.keyFindings.length > 0
        ? payload.keyFindings.map((s) => String(s))
        : base.keyFindings,
    recommendedSteps:
      Array.isArray(payload.recommendedSteps) && payload.recommendedSteps.length > 0
        ? payload.recommendedSteps.map((s) => String(s))
        : base.recommendedSteps,
    readOnlyCommands:
      Array.isArray(payload.readOnlyCommands) && payload.readOnlyCommands.length > 0
        ? payload.readOnlyCommands.map((s) => String(s))
        : base.readOnlyCommands,
    suggestedFix: {
      ...base.suggestedFix,
      description: payload.fixDescription?.trim() || base.suggestedFix.description,
      patchYaml: payload.advisoryYaml?.trim() || base.suggestedFix.patchYaml,
    },
  };
}

export async function diagnosePodWithAi(
  clusterId: string,
  namespace: string,
  podName: string
): Promise<PodDiagnosticReport> {
  const baseline = await diagnosePodResource(clusterId, namespace, podName);
  const clients = getClusterApiClients(clusterId);

  let eventsSummary: PodDiagnosticReport['eventsSummary'] = [];
  if (clients) {
    try {
      const evRes = await clients.coreApi.listNamespacedEvent({
        namespace,
        fieldSelector: `involvedObject.name=${podName}`,
      });
      eventsSummary = summarizeEvents(evRes.items || [], 12);
    } catch {
      // Non-fatal
    }
  }

  const enrichedBaseline: PodDiagnosticReport = {
    ...baseline,
    resourceType: 'pod',
    readOnlyNotice: READ_ONLY_NOTICE,
    eventsSummary,
    readOnlyCommands: [
      `kubectl describe pod ${podName} -n ${namespace}`,
      `kubectl logs ${podName} -n ${namespace} --tail=100`,
      `kubectl get events -n ${namespace} --field-selector involvedObject.name=${podName}`,
    ],
  };

  const telemetryContext = JSON.stringify(
    {
      targetType: 'Pod',
      name: podName,
      namespace,
      status: baseline.status,
      ruleBaseline: {
        severity: baseline.severity,
        rootCause: baseline.rootCause,
        evidence: baseline.evidence,
      },
      recentEvents: eventsSummary,
      logTail: (baseline.rawLogs || '').slice(-3500),
    },
    null,
    2
  );

  logAi('info', 'diagnose.pod.start', { clusterId, namespace, podName });
  const llmRes = await callReadOnlyLlm(telemetryContext);
  const report = {
    ...mergeLlmIntoReport(enrichedBaseline, llmRes),
    telemetryContext: redactSensitiveText(telemetryContext),
  };
  logAi('info', 'diagnose.pod.done', {
    clusterId,
    namespace,
    podName,
    engine: report.analysisEngine,
    severity: report.severity,
  });
  return report;
}

export async function diagnoseDeploymentWithAi(
  clusterId: string,
  namespace: string,
  deploymentName: string
): Promise<PodDiagnosticReport> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) {
    throw new Error(`Cluster ${clusterId} not connected.`);
  }

  const deployment = await clients.appsApi.readNamespacedDeployment({
    name: deploymentName,
    namespace,
  });

  const desired = deployment.spec?.replicas ?? 1;
  const ready = deployment.status?.readyReplicas ?? 0;
  const available = deployment.status?.availableReplicas ?? 0;
  const unavailable = deployment.status?.unavailableReplicas ?? 0;
  const conditions = deployment.status?.conditions || [];

  const matchLabels = deployment.spec?.selector?.matchLabels || {};
  const labelSelector = Object.entries(matchLabels)
    .map(([k, v]) => `${k}=${v}`)
    .join(',');

  let pods: k8s.V1Pod[] = [];
  try {
    const podList = await clients.coreApi.listNamespacedPod({
      namespace,
      ...(labelSelector ? { labelSelector } : {}),
    });
    pods = podList.items || [];
    if (!labelSelector) {
      pods = pods.filter((p) => p.metadata?.name?.startsWith(`${deploymentName}-`));
    }
  } catch {
    // Non-fatal
  }

  let nsEvents: k8s.CoreV1Event[] = [];
  try {
    const evList = await clients.coreApi.listNamespacedEvent({ namespace });
    const relatedNames = new Set<string>([
      deploymentName,
      ...pods.map((p) => p.metadata?.name || '').filter(Boolean),
    ]);
    nsEvents = (evList.items || []).filter((e) => {
      const objName = e.involvedObject?.name || '';
      return relatedNames.has(objName) || objName.startsWith(`${deploymentName}-`);
    });
  } catch {
    // Non-fatal
  }

  const unhealthyPods = pods.filter((p) => {
    const phase = p.status?.phase;
    const waiting = p.status?.containerStatuses?.some((c) => Boolean(c.state?.waiting));
    const terminated = p.status?.containerStatuses?.some((c) => Boolean(c.state?.terminated));
    return phase !== 'Running' || waiting || terminated;
  });

  const samplePods = (unhealthyPods.length > 0 ? unhealthyPods : pods).slice(0, 2);
  const sampleLogs: string[] = [];
  for (const p of samplePods) {
    const pName = p.metadata?.name;
    if (!pName) continue;
    try {
      const log = await fetchPodLogsContent(clusterId, namespace, pName, undefined, 40, false);
      if (log) sampleLogs.push(`--- ${pName} ---\n${log}`);
    } catch {
      try {
        const prev = await fetchPodLogsContent(clusterId, namespace, pName, undefined, 40, true);
        if (prev) sampleLogs.push(`--- ${pName} (previous) ---\n${prev}`);
      } catch {
        // Ignore unavailable logs
      }
    }
  }

  const eventsSummary = summarizeEvents(nsEvents, 15);
  const warningEvents = eventsSummary.filter((e) => e.type === 'Warning');

  const failingCond = conditions.find((c) => c.status === 'False' || (c.type === 'ReplicaFailure' && c.status === 'True'));
  let severity: PodDiagnosticReport['severity'] = 'info';
  let rootCause = 'Deployment Replicas Healthy';
  let explanation = `Deployment ${deploymentName} in ${namespace} has ${ready}/${desired} ready replicas.`;

  if (ready < desired || unhealthyPods.length > 0 || failingCond) {
    severity = ready === 0 && desired > 0 ? 'critical' : 'warning';
    if (failingCond?.message) {
      rootCause = failingCond.reason || 'Deployment Progression / Availability Issue';
      explanation = failingCond.message;
    } else if (warningEvents[0]) {
      rootCause = warningEvents[0].reason || 'Workload Warning Events Detected';
      explanation = warningEvents[0].message;
    } else {
      rootCause = `Replica Shortage (${ready}/${desired} Ready)`;
      explanation = `${unavailable || desired - ready} replica(s) are not yet ready or failed scheduling/startup.`;
    }
  }

  const combinedLogs = redactSensitiveText(sampleLogs.join('\n\n'));
  const firstContainer = deployment.spec?.template?.spec?.containers?.[0];

  const baseline: PodDiagnosticReport = {
    resourceType: 'deployment',
    podName: deploymentName,
    namespace,
    severity,
    status: `${ready}/${desired} Ready`,
    rootCause,
    explanation,
    analysisEngine: 'rules',
    readOnlyNotice: READ_ONLY_NOTICE,
    eventsSummary,
    keyFindings: [
      `Replicas: ${ready} ready / ${available} available / ${desired} desired`,
      `Matching Pods: ${pods.length} total (${unhealthyPods.length} unhealthy or non-running)`,
      ...(failingCond ? [`Condition ${failingCond.type}=${failingCond.status}: ${failingCond.message || failingCond.reason}`] : []),
      ...(warningEvents[0] ? [`Latest Warning Event (${warningEvents[0].reason}): ${warningEvents[0].message}`] : []),
    ],
    recommendedSteps: [
      'Inspect ReplicaSet and Pod events for scheduling, image pull, or probe failures.',
      'Compare container resource requests/limits and environment Secret/ConfigMap references.',
    ],
    readOnlyCommands: [
      `kubectl describe deployment ${deploymentName} -n ${namespace}`,
      `kubectl rollout status deployment/${deploymentName} -n ${namespace} --watch=false`,
      `kubectl get pods -n ${namespace}${labelSelector ? ` -l ${labelSelector}` : ''}`,
      `kubectl get events -n ${namespace} --sort-by=.lastTimestamp`,
    ],
    evidence: {
      containerName: firstContainer?.name,
      memoryLimit: firstContainer?.resources?.limits?.['memory'] || 'unlimited',
      cpuLimit: firstContainer?.resources?.limits?.['cpu'] || 'unlimited',
      failedEvent: warningEvents[0]?.message,
      relevantLogSnippet: combinedLogs ? combinedLogs.split('\n').slice(-20).join('\n') : undefined,
    },
    suggestedFix: {
      description:
        severity === 'info'
          ? 'No remediation required; continue normal monitoring.'
          : 'Review the ReplicaSet events, container exit reasons, and resource specifications above before updating Git/manifests.',
      actionType: severity === 'info' ? 'none' : 'check-config',
      targetWorkload: {
        kind: 'Deployment',
        name: deploymentName,
        namespace,
      },
    },
    rawLogs: combinedLogs || 'No recent pod container logs captured.',
    analyzedAt: new Date().toISOString(),
  };

  const telemetryContext = JSON.stringify(
    {
      targetType: 'Deployment',
      name: deploymentName,
      namespace,
      replicas: { desired, ready, available, unavailable },
      strategy: deployment.spec?.strategy?.type,
      conditions: conditions.map((c) => ({
        type: c.type,
        status: c.status,
        reason: c.reason,
        message: c.message,
      })),
      pods: pods.slice(0, 12).map((p) => ({
        name: p.metadata?.name,
        phase: p.status?.phase,
        restarts: (p.status?.containerStatuses || []).reduce((acc, c) => acc + (c.restartCount || 0), 0),
        waitingReason: p.status?.containerStatuses?.find((c) => c.state?.waiting)?.state?.waiting?.reason,
        waitingMessage: p.status?.containerStatuses?.find((c) => c.state?.waiting)?.state?.waiting?.message,
        terminatedReason: p.status?.containerStatuses?.find((c) => c.state?.terminated)?.state?.terminated?.reason,
      })),
      recentEvents: eventsSummary,
      samplePodLogs: combinedLogs.slice(-3500),
    },
    null,
    2
  );

  logAi('info', 'diagnose.deployment.start', { clusterId, namespace, deploymentName });
  const llmRes = await callReadOnlyLlm(telemetryContext);
  const report = {
    ...mergeLlmIntoReport(baseline, llmRes),
    telemetryContext: redactSensitiveText(telemetryContext),
  };
  logAi('info', 'diagnose.deployment.done', {
    clusterId,
    namespace,
    deploymentName,
    engine: report.analysisEngine,
    severity: report.severity,
  });
  return report;
}

export async function diagnoseClusterEventsWithAi(
  clusterId: string,
  namespace?: string
): Promise<PodDiagnosticReport> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) {
    throw new Error(`Cluster ${clusterId} not connected.`);
  }

  const targetNs = namespace && namespace !== 'all' ? namespace : undefined;

  const [nodesRes, podsRes, eventsRes] = await Promise.all([
    clients.coreApi.listNode().catch(() => ({ items: [] as k8s.V1Node[] })),
    (targetNs
      ? clients.coreApi.listNamespacedPod({ namespace: targetNs })
      : clients.coreApi.listPodForAllNamespaces()
    ).catch(() => ({ items: [] as k8s.V1Pod[] })),
    (targetNs
      ? clients.coreApi.listNamespacedEvent({ namespace: targetNs })
      : clients.coreApi.listEventForAllNamespaces()
    ).catch(() => ({ items: [] as k8s.CoreV1Event[] })),
  ]);

  const nodes = nodesRes.items || [];
  const pods = podsRes.items || [];
  const allEvents = eventsRes.items || [];

  const unhealthyNodes = nodes.filter((n) => {
    const conds = n.status?.conditions || [];
    const ready = conds.find((c) => c.type === 'Ready');
    const pressure = conds.some((c) => c.type !== 'Ready' && c.status === 'True');
    return ready?.status !== 'True' || pressure;
  });

  const unhealthyPods = pods.filter((p) => {
    const phase = p.status?.phase || '';
    if (phase === 'Succeeded') return false;
    if (phase !== 'Running') return true;
    return (p.status?.containerStatuses || []).some((c) => !c.ready || c.restartCount > 3);
  });

  const warningEvents = allEvents.filter((e) => e.type === 'Warning');
  const eventsSummary = summarizeEvents(warningEvents.length > 0 ? warningEvents : allEvents, 20);

  let severity: PodDiagnosticReport['severity'] = 'info';
  let rootCause = 'Cluster Events & Node Posture Nominal';
  let explanation = `Scanned ${nodes.length} nodes, ${pods.length} pods, and ${allEvents.length} events. No critical warnings detected.`;

  if (unhealthyNodes.length > 0 || unhealthyPods.length > 0 || warningEvents.length > 0) {
    severity = unhealthyNodes.length > 0 || unhealthyPods.length >= 3 ? 'critical' : 'warning';
    rootCause =
      unhealthyNodes.length > 0
        ? `${unhealthyNodes.length} Node(s) Reporting NotReady / Pressure Conditions`
        : warningEvents[0]?.reason
        ? `Cluster Warning: ${warningEvents[0].reason}`
        : `${unhealthyPods.length} Pod(s) Degraded Across ${targetNs || 'All Namespaces'}`;
    explanation = `Observed ${unhealthyNodes.length} degraded node(s), ${unhealthyPods.length} unhealthy/restarting pod(s), and ${warningEvents.length} Warning event(s).`;
  }

  const baseline: PodDiagnosticReport = {
    resourceType: 'cluster',
    podName: targetNs ? `Namespace ${targetNs}` : `Cluster ${clusterId}`,
    namespace: targetNs || 'all-namespaces',
    severity,
    status: `${warningEvents.length} Warnings · ${unhealthyPods.length} Degraded Pods`,
    rootCause,
    explanation,
    analysisEngine: 'rules',
    readOnlyNotice: READ_ONLY_NOTICE,
    eventsSummary,
    keyFindings: [
      `Nodes: ${nodes.length - unhealthyNodes.length}/${nodes.length} Ready without pressure`,
      `Pods: ${unhealthyPods.length} unhealthy/high-restart out of ${pods.length} scanned`,
      `Warning Events: ${warningEvents.length} total (${eventsSummary.length} most recent attached)`,
    ],
    recommendedSteps: [
      'Triage the top Warning events below by frequency and affected resource.',
      'Inspect failing pods individually via Pod AI Diagnostics or describe events with kubectl.',
    ],
    readOnlyCommands: [
      'kubectl get nodes -o wide',
      targetNs
        ? `kubectl get events -n ${targetNs} --field-selector type=Warning --sort-by=.lastTimestamp`
        : 'kubectl get events -A --field-selector type=Warning --sort-by=.lastTimestamp',
      targetNs
        ? `kubectl get pods -n ${targetNs}`
        : 'kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded',
    ],
    evidence: {
      failedEvent: eventsSummary.find((e) => e.type === 'Warning')?.message,
      relevantLogSnippet: eventsSummary
        .slice(0, 10)
        .map((e) => `[${e.type}] ${e.involvedObject || 'Cluster'} (${e.reason} x${e.count || 1}): ${e.message}`)
        .join('\n'),
    },
    suggestedFix: {
      description:
        severity === 'info'
          ? 'Cluster events look clean.'
          : 'Address top warning patterns (node pressure, image pull errors, scheduling constraints) using your GitOps or manifest workflow.',
      actionType: severity === 'info' ? 'none' : 'check-config',
    },
    analyzedAt: new Date().toISOString(),
  };

  const telemetryContext = JSON.stringify(
    {
      targetType: 'ClusterEvents',
      clusterId,
      scopeNamespace: targetNs || 'all-namespaces',
      nodeSummary: {
        total: nodes.length,
        degraded: unhealthyNodes.map((n) => ({
          name: n.metadata?.name,
          conditions: (n.status?.conditions || [])
            .filter((c) => (c.type === 'Ready' && c.status !== 'True') || (c.type !== 'Ready' && c.status === 'True'))
            .map((c) => ({ type: c.type, status: c.status, reason: c.reason, message: c.message })),
        })),
      },
      degradedPods: unhealthyPods.slice(0, 15).map((p) => ({
        name: p.metadata?.name,
        namespace: p.metadata?.namespace,
        phase: p.status?.phase,
        waitingReason: p.status?.containerStatuses?.find((c) => c.state?.waiting)?.state?.waiting?.reason,
        restarts: (p.status?.containerStatuses || []).reduce((acc, c) => acc + (c.restartCount || 0), 0),
      })),
      recentEvents: eventsSummary,
    },
    null,
    2
  );

  logAi('info', 'diagnose.cluster.start', { clusterId, namespace: targetNs || 'all' });
  const llmRes = await callReadOnlyLlm(telemetryContext);
  const report = {
    ...mergeLlmIntoReport(baseline, llmRes),
    telemetryContext: redactSensitiveText(telemetryContext),
  };
  logAi('info', 'diagnose.cluster.done', {
    clusterId,
    namespace: targetNs || 'all',
    engine: report.analysisEngine,
    severity: report.severity,
  });
  return report;
}

const KIND_TO_PLURAL: Record<string, string> = {
  pod: 'pods',
  pods: 'pods',
  deployment: 'deployments',
  deployments: 'deployments',
  daemonset: 'daemonsets',
  daemonsets: 'daemonsets',
  statefulset: 'statefulsets',
  statefulsets: 'statefulsets',
  replicaset: 'replicasets',
  replicasets: 'replicasets',
  job: 'jobs',
  jobs: 'jobs',
  cronjob: 'cronjobs',
  cronjobs: 'cronjobs',
  service: 'services',
  services: 'services',
  ingress: 'ingresses',
  ingresses: 'ingresses',
  networkpolicy: 'networkpolicies',
  networkpolicies: 'networkpolicies',
  configmap: 'configmaps',
  configmaps: 'configmaps',
  secret: 'secrets',
  secrets: 'secrets',
  pvc: 'pvcs',
  pvcs: 'pvcs',
  persistentvolumeclaim: 'pvcs',
  persistentvolumeclaims: 'pvcs',
  pv: 'pvs',
  pvs: 'pvs',
  persistentvolume: 'pvs',
  persistentvolumes: 'pvs',
  node: 'nodes',
  nodes: 'nodes',
  namespace: 'namespaces',
  namespaces: 'namespaces',
  hpa: 'hpas',
  hpas: 'hpas',
  horizontalpodautoscaler: 'hpas',
  serviceaccount: 'serviceaccounts',
  serviceaccounts: 'serviceaccounts',
  storageclass: 'storageclasses',
  storageclasses: 'storageclasses',
  gateway: 'gateways',
  gateways: 'gateways',
  httproute: 'httproutes',
  httproutes: 'httproutes',
};

export async function diagnoseGenericResourceWithAi(
  clusterId: string,
  kind: string,
  namespace: string | undefined,
  resourceName: string
): Promise<PodDiagnosticReport> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) {
    throw new Error(`Cluster ${clusterId} not connected.`);
  }

  const normalizedKind = kind.trim();
  const lowerKind = normalizedKind.toLowerCase();
  const pluralType = KIND_TO_PLURAL[lowerKind] || (lowerKind.endsWith('s') ? lowerKind : `${lowerKind}s`);
  const targetNs = namespace && namespace !== 'all' && namespace !== '-' ? namespace : 'default';

  let manifestYaml = '';
  if (pluralType === 'secrets') {
    manifestYaml = `# Secret data intentionally redacted in read-only AI diagnostics.\nkind: Secret\nmetadata:\n  name: ${resourceName}\n  namespace: ${targetNs}`;
  } else {
    try {
      manifestYaml = await fetchResourceYamlContent(clusterId, pluralType, resourceName, targetNs);
    } catch {
      manifestYaml = '';
    }
  }

  let events: k8s.CoreV1Event[] = [];
  try {
    const evRes =
      pluralType === 'nodes' || pluralType === 'namespaces' || pluralType === 'pvs' || pluralType === 'storageclasses'
        ? await clients.coreApi.listEventForAllNamespaces({
            fieldSelector: `involvedObject.name=${resourceName}`,
          })
        : await clients.coreApi.listNamespacedEvent({
            namespace: targetNs,
            fieldSelector: `involvedObject.name=${resourceName}`,
          });
    events = evRes.items || [];
  } catch {
    // Non-fatal
  }

  let relatedPodsSummary: any[] = [];
  if (['daemonsets', 'statefulsets', 'replicasets', 'jobs'].includes(pluralType)) {
    try {
      const podRes = await clients.coreApi.listNamespacedPod({ namespace: targetNs });
      const matching = (podRes.items || []).filter((p) =>
        p.metadata?.name?.startsWith(`${resourceName}-`)
      );
      relatedPodsSummary = matching.slice(0, 10).map((p) => ({
        name: p.metadata?.name,
        phase: p.status?.phase,
        restarts: (p.status?.containerStatuses || []).reduce((acc, c) => acc + (c.restartCount || 0), 0),
        waitingReason: p.status?.containerStatuses?.find((c) => c.state?.waiting)?.state?.waiting?.reason,
      }));
    } catch {
      // Non-fatal
    }
  }

  const eventsSummary = summarizeEvents(events, 15);
  const warningEvents = eventsSummary.filter((e) => e.type === 'Warning');

  const safeManifest = redactSensitiveText(manifestYaml).slice(0, 5000);
  const telemetryContext = JSON.stringify(
    {
      targetType: normalizedKind,
      name: resourceName,
      namespace: targetNs,
      warningEventsCount: warningEvents.length,
      recentEvents: eventsSummary,
      ...(relatedPodsSummary.length > 0 ? { relatedPods: relatedPodsSummary } : {}),
      manifestYamlSnippet: safeManifest || 'Manifest YAML unavailable or cluster-scoped.',
    },
    null,
    2
  );

  const cmdNsFlag = ['nodes', 'namespaces', 'pvs', 'storageclasses'].includes(pluralType)
    ? ''
    : ` -n ${targetNs}`;
  const baseline: PodDiagnosticReport = {
    resourceType: normalizedKind,
    podName: resourceName,
    namespace: targetNs,
    severity: warningEvents.length > 0 ? 'warning' : 'info',
    status: warningEvents.length > 0 ? `${warningEvents.length} Warning Events` : 'Inspected',
    rootCause: `${normalizedKind} ${resourceName} Inspected`,
    explanation: `Collected live manifest and ${eventsSummary.length} events for ${normalizedKind} ${resourceName}.`,
    readOnlyNotice: READ_ONLY_NOTICE,
    eventsSummary,
    readOnlyCommands: [
      `kubectl describe ${lowerKind} ${resourceName}${cmdNsFlag}`,
      `kubectl get ${lowerKind} ${resourceName}${cmdNsFlag} -o yaml`,
      `kubectl get events${cmdNsFlag || ' -A'} --field-selector involvedObject.name=${resourceName}`,
    ],
    evidence: {
      failedEvent: warningEvents[0]?.message,
      relevantLogSnippet: safeManifest ? safeManifest.split('\n').slice(0, 24).join('\n') : undefined,
    },
    suggestedFix: {
      description: 'Review the collected telemetry and advisory steps.',
      actionType: 'none',
    },
    analyzedAt: new Date().toISOString(),
  };

  logAi('info', 'diagnose.generic.start', { clusterId, kind: normalizedKind, namespace: targetNs, resourceName });
  const llmRes = await callReadOnlyLlm(telemetryContext);
  const report = {
    ...mergeLlmIntoReport(baseline, llmRes),
    telemetryContext: redactSensitiveText(telemetryContext),
  };
  logAi('info', 'diagnose.generic.done', {
    clusterId,
    kind: normalizedKind,
    namespace: targetNs,
    resourceName,
    engine: report.analysisEngine,
    severity: report.severity,
  });
  return report;
}

const STRICT_READ_ONLY_CHAT_SYSTEM_PROMPT = `You are NextKube Read-Only Kubernetes SRE Chat Assistant.
STRICT SECURITY POLICY:
- You are strictly READ-ONLY. Never claim to have applied, patched, restarted, deleted, scaled, or executed commands against the cluster.
- Ground all answers in the provided Kubernetes resource telemetry, events, and redacted logs.
- Format your responses cleanly using Markdown: concise headings, bullet points, alternative resolution options with trade-offs, and read-only kubectl verification commands or advisory YAML snippets clearly labeled for operator review.`;

export async function chatWithAiDiagnostics(
  clusterId: string,
  input: {
    resourceType: string;
    resourceName: string;
    namespace?: string;
    telemetryContext?: string;
    initialSummary?: string;
    messages: AiDiagnosticChatMessage[];
  }
): Promise<{
  success: boolean;
  reply?: string;
  provider?: AiProviderType;
  model?: string;
  error?: string;
}> {
  const cfg = await resolveActiveLlmConfig();
  if (!cfg) {
    return {
      success: false,
      error: 'No LLM API key configured. Open Settings -> AI Diagnostics (LLM) to add your provider key.',
    };
  }

  const sanitizedHistory = (input.messages || [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-16)
    .map((m) => ({
      role: m.role,
      content: redactSensitiveText(m.content.trim()),
    }));

  if (sanitizedHistory.length === 0) {
    return { success: false, error: 'Cannot send an empty chat message.' };
  }

  const contextEnvelope = redactSensitiveText(
    [
      `Target Cluster: ${clusterId}`,
      `Resource: ${input.resourceType} ${input.namespace ? `${input.namespace}/` : ''}${input.resourceName}`,
      input.initialSummary ? `Initial Diagnostic Summary:\n${input.initialSummary}` : '',
      input.telemetryContext ? `Collected Live Telemetry (Read-Only Snapshot):\n${input.telemetryContext.slice(0, 9000)}` : '',
    ]
      .filter(Boolean)
      .join('\n\n')
  );

  const groundedMessages: AiDiagnosticChatMessage[] = [
    {
      role: 'user',
      content: `Here is the live read-only Kubernetes telemetry context for our session:\n\n${contextEnvelope}`,
    },
    {
      role: 'assistant',
      content: 'Understood. I have reviewed the read-only cluster telemetry and I am ready to answer follow-up questions.',
    },
    ...sanitizedHistory,
  ];

  try {
    const reply = await invokeLlmChatRaw(
      {
        provider: cfg.provider,
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        apiKey: cfg.apiKey || '',
      },
      STRICT_READ_ONLY_CHAT_SYSTEM_PROMPT,
      groundedMessages
    );
    return {
      success: true,
      reply,
      provider: cfg.provider,
      model: cfg.model,
    };
  } catch (err: any) {
    return {
      success: false,
      provider: cfg.provider,
      model: cfg.model,
      error: err?.message || 'LLM chat request failed.',
    };
  }
}
