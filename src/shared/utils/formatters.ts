/**
 * Formats raw Kubernetes memory quantities (e.g. `32685344Ki`, `16384Mi`) into human-readable GiB.
 */
export function formatK8sMemory(raw?: string): string {
  if (!raw) return '—';
  const kiMatch = raw.match(/^(\d+)Ki$/);
  if (kiMatch) {
    return `${(Number(kiMatch[1]) / (1024 * 1024)).toFixed(1)} GiB`;
  }
  const miMatch = raw.match(/^(\d+)Mi$/);
  if (miMatch) {
    return `${(Number(miMatch[1]) / 1024).toFixed(1)} GiB`;
  }
  return raw;
}

/**
 * Condenses long container registry paths into readable `repo:tag` labels while preserving digests cleanly.
 */
export function formatImageShort(image?: string): string {
  if (!image) return '—';
  const parts = image.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return '—';

  const first = parts[0];
  const digestIdx = first.indexOf('@sha256:');
  let shortFirst: string;
  if (digestIdx !== -1) {
    const repoPart = first.slice(0, digestIdx).split('/').pop() || first;
    const hashPrefix = first.slice(digestIdx + 8, digestIdx + 15);
    shortFirst = `${repoPart}@${hashPrefix}…`;
  } else {
    shortFirst = first.split('/').pop() || first;
  }

  return parts.length > 1 ? `${shortFirst} (+${parts.length - 1})` : shortFirst;
}

/**
 * Truncates long Kubernetes names in the middle so unique pod/node suffixes stay visible.
 */
export function formatMiddleTruncate(value: string, maxLen = 24): string {
  if (!value || value.length <= maxLen) return value;
  const keepStart = Math.ceil((maxLen - 1) * 0.58);
  const keepEnd = Math.floor((maxLen - 1) * 0.42);
  return `${value.slice(0, keepStart)}…${value.slice(-keepEnd)}`;
}
