import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const PASSWORD_PEPPER =
  process.env.SESSION_SECRET || 'zenvio-dev-secret-change-in-production-2026';

const BCRYPT_COST = 12;

export function isBcryptHash(storedHash: string): boolean {
  return /^\$2[aby]\$\d{2}\$/.test(storedHash || '');
}

/**
 * Hashes passwords with bcryptjs (cost factor 12).
 */
export function hashPasswordBcrypt(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_COST);
}

/**
 * Kept as a compatible export name; uses bcryptjs for all new & updated passwords.
 */
export function hashPasswordScrypt(password: string): string {
  return hashPasswordBcrypt(password);
}

/**
 * Verifies bcrypt hashes ($2a$/$2b$/$2y$) AND legacy scrypt hashes (salt:hex)
 * so previously seeded SQLite accounts continue authenticating cleanly.
 */
export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (isBcryptHash(storedHash)) {
    try {
      return bcrypt.compareSync(password, storedHash);
    } catch {
      return false;
    }
  }
  if (!storedHash.includes(':')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const originalBuf = Buffer.from(originalHex, 'hex');
    if (derived.length !== originalBuf.length) return false;
    return crypto.timingSafeEqual(derived, originalBuf);
  } catch {
    return false;
  }
}

export function hashSha256(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function generateSecureResetToken(): string {
  const part1 = crypto.randomBytes(3).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ZNV-${part1}-${part2}`;
}

function getOAuthCipherKey(): Buffer {
  const secret = process.env.OAUTH_ENCRYPTION_KEY || PASSWORD_PEPPER;
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts OAuth access/refresh tokens at rest using AES-256-GCM.
 * Encrypted tokens are never serialized to frontend API responses.
 */
export function encryptOAuthToken(plaintext: string): string {
  if (!plaintext) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getOAuthCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptOAuthToken(ciphertext: string): string {
  if (!ciphertext) return '';
  const [ivHex, tagHex, encHex] = ciphertext.split(':');
  if (!ivHex || !tagHex || !encHex) return '';
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getOAuthCipherKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const dec = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  return dec.toString('utf8');
}
