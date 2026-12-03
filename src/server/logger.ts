type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEY_PATTERN = /(key|token|secret|password|passwd|kubeconfig|credential|auth)/i;

/**
 * Emits structured, secret-safe single-line logs to pod stdout/stderr
 * so `kubectl logs` captures all Portlight operational activity.
 */
export function logServer(
  scope: string,
  level: LogLevel,
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const safeMeta: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (v === undefined) continue;
    if (SENSITIVE_KEY_PATTERN.test(k) && typeof v === 'string') {
      safeMeta[k] = '<REDACTED>';
    } else {
      safeMeta[k] = v;
    }
  }
  const hasMeta = Object.keys(safeMeta).length > 0;
  const line = `[Portlight][${scope}] ${new Date().toISOString()} ${event}${hasMeta ? ` ${JSON.stringify(safeMeta)}` : ''}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}
