/** Vercel Cron sends Authorization: Bearer $CRON_SECRET when that env var is set. */
export function isCronAuthorized(req) {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) return false;
  return String(req.headers?.authorization || '') === `Bearer ${secret}`;
}
