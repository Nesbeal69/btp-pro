export function rehabHashId(hash: string): string | null {
  return new URLSearchParams(hash.replace(/^#/, '')).get('rehab') || null;
}
