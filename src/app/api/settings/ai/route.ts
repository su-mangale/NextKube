import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifySessionToken } from '@/server/jwt';
import {
  deleteAiSettings,
  getSanitizedAiSettings,
  saveAiSettings,
  testAiConnection,
} from '@/server/ai-diagnostics';
import { AiProviderType } from '@/shared/types/dashboard.types';

async function authenticate(req: NextRequest) {
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

const VALID_PROVIDERS: AiProviderType[] = ['openai', 'anthropic', 'gemini', 'openai-compatible'];

export async function GET(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const settings = await getSanitizedAiSettings();
  return NextResponse.json(settings);
}

export async function PUT(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role === 'viewer') {
    return NextResponse.json(
      { error: 'Viewers cannot modify AI diagnostics configuration.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const provider: AiProviderType = VALID_PROVIDERS.includes(body?.provider)
      ? body.provider
      : 'openai';

    const updated = await saveAiSettings({
      enabled: Boolean(body?.enabled),
      provider,
      model: String(body?.model || ''),
      baseUrl: body?.baseUrl !== undefined ? String(body.baseUrl) : undefined,
      apiKey: typeof body?.apiKey === 'string' ? body.apiKey : undefined,
      clearApiKey: Boolean(body?.clearApiKey),
    });

    return NextResponse.json(updated);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to save AI diagnostics settings.' },
      { status: 400 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role === 'viewer') {
    return NextResponse.json({ error: 'Viewers cannot run AI connection tests.' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const provider: AiProviderType = VALID_PROVIDERS.includes(body?.provider)
      ? body.provider
      : 'openai';

    const result = await testAiConnection({
      provider,
      model: String(body?.model || ''),
      baseUrl: body?.baseUrl ? String(body.baseUrl) : undefined,
      apiKey: typeof body?.apiKey === 'string' ? body.apiKey : undefined,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, latencyMs: 0, error: err?.message || 'Connection test failed.' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role === 'viewer') {
    return NextResponse.json(
      { error: 'Viewers cannot delete AI diagnostics credentials.' },
      { status: 403 }
    );
  }
  const settings = await deleteAiSettings();
  return NextResponse.json(settings);
}
