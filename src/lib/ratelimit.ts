/**
 * In-memory login rate limiting. Single-process app, so a Map is sufficient.
 *
 * Two layers:
 *  - per-account: 5 failed attempts → that account locks for 15 minutes
 *  - per-IP:     20 failed attempts in 15 minutes → that IP is throttled
 *    (protects against attackers rotating through many usernames)
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_ACCOUNT = 5;
const MAX_PER_IP = 20;

interface Entry {
  failures: number[];   // timestamps of recent failures
  lockedUntil: number;  // epoch ms; 0 = not locked
}

const byAccount = new Map<string, Entry>();
const byIp = new Map<string, Entry>();

function prune(entry: Entry, now: number) {
  entry.failures = entry.failures.filter(t => now - t < WINDOW_MS);
}

function check(map: Map<string, Entry>, key: string, max: number): { blocked: boolean; retryAfterMin: number } {
  const now = Date.now();
  const entry = map.get(key);
  if (!entry) return { blocked: false, retryAfterMin: 0 };
  if (entry.lockedUntil > now) {
    return { blocked: true, retryAfterMin: Math.ceil((entry.lockedUntil - now) / 60000) };
  }
  prune(entry, now);
  if (entry.failures.length >= max) {
    entry.lockedUntil = now + WINDOW_MS;
    return { blocked: true, retryAfterMin: 15 };
  }
  return { blocked: false, retryAfterMin: 0 };
}

function recordFailure(map: Map<string, Entry>, key: string) {
  const entry = map.get(key) ?? { failures: [], lockedUntil: 0 };
  entry.failures.push(Date.now());
  map.set(key, entry);
}

export function checkLoginAllowed(email: string, ip: string): { blocked: boolean; retryAfterMin: number } {
  const acct = check(byAccount, email.toLowerCase(), MAX_PER_ACCOUNT);
  if (acct.blocked) return acct;
  return check(byIp, ip, MAX_PER_IP);
}

export function recordLoginFailure(email: string, ip: string) {
  recordFailure(byAccount, email.toLowerCase());
  recordFailure(byIp, ip);
}

export function recordLoginSuccess(email: string) {
  byAccount.delete(email.toLowerCase());
}

/** Best-effort client IP (behind Cloudflare tunnel, CF-Connecting-IP is authoritative). */
export function clientIp(headers: Headers): string {
  return (
    headers.get('cf-connecting-ip') ||
    headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    'unknown'
  );
}
