/**
 * Builds a Vault API URL from path segments that may come from application data.
 *
 * Segments can contain `/` (nested engines or secret paths), but `.` / `..` parts are
 * rejected and every part is URL-encoded, so a crafted secret key or role name cannot
 * traverse to a different Vault endpoint (e.g. `../../sys/...`) or inject a query string.
 */
export function buildVaultUrl(hostname: string, ...segments: (string | undefined)[]): string {
  const parts = segments
    .filter((segment): segment is string => segment !== undefined && segment !== '')
    .flatMap(segment => segment.split('/'))
    .filter(part => part !== '');

  for (const part of parts) {
    if (part === '.' || part === '..') {
      throw new Error(`Invalid Vault path segment: "${part}"`);
    }
  }

  return `${hostname}/v1/${parts.map(encodeURIComponent).join('/')}`;
}
