import crypto from 'crypto';

export function generateVerificationSecret() {
  return crypto.randomBytes(32).toString('hex');
}

/** Canonical buyer-verification payload. Bind email, product, and optional order/expiry. */
export function verificationPayload({ email, productHandle, orderId, expires } = {}) {
  return [
    String(email || '').trim().toLowerCase(),
    String(productHandle || '').trim(),
    String(orderId || '').trim(),
    expires == null || expires === '' ? '' : String(expires).trim(),
  ].join('\n');
}

export function signBuyerVerification(secret, fields) {
  return crypto.createHmac('sha256', String(secret)).update(verificationPayload(fields)).digest('hex');
}

export function secretsMatch(provided, expected) {
  const a = Buffer.from(String(provided || ''));
  const b = Buffer.from(String(expected || ''));
  if (!a.length || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verificationExpiryOpen(expires) {
  if (expires == null || expires === '') return true;
  const raw = String(expires).trim();
  const asNumber = Number(raw);
  const when = Number.isFinite(asNumber) && raw !== '' && !raw.includes('-') && !raw.includes(':')
    ? new Date(asNumber > 1e12 ? asNumber : asNumber * 1000)
    : new Date(raw);
  if (Number.isNaN(when.getTime())) return false;
  return when.getTime() > Date.now();
}

export function buyerVerificationMatches(secret, fields, providedHash) {
  if (!secret || !providedHash) return false;
  if (!verificationExpiryOpen(fields?.expires)) return false;
  const expected = signBuyerVerification(secret, fields);
  return secretsMatch(providedHash, expected);
}

export function omitVerificationSecret(store) {
  if (!store) return store;
  const obj = typeof store.toObject === 'function' ? store.toObject() : { ...store };
  delete obj.verificationSecret;
  return obj;
}
