import crypto from 'crypto';
import { getEnv } from '../config/env';

function hmacSign(payload: string): string {
  const secret = getEnv().QR_HMAC_SECRET;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex').slice(0, 24);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * RM-08 : QR repas signé HMAC : CE_ORD:<orderId>:<userId>:<YYYY-MM-DD>:<sig>
 */
export function signOrderQr(orderId: string, userId: string, dateStr: string): string {
  const body = `CE_ORD:${orderId}:${userId}:${dateStr}`;
  const sig = hmacSign(body);
  return `${body}:${sig}`;
}

export function verifyOrderQr(code: string): { orderId: string; userId: string; dateStr: string } | null {
  const parts = code.trim().split(':');
  if (parts.length !== 5 || parts[0] !== 'CE_ORD') return null;
  const [, orderId, userId, dateStr, sig] = parts;
  const body = `CE_ORD:${orderId}:${userId}:${dateStr}`;
  const expected = hmacSign(body);
  if (!timingSafeEqualStr(sig, expected)) return null;
  return { orderId, userId, dateStr };
}

/**
 * RM-09 : QR identité permanent signé HMAC : CE_ID:<userId>:<matricule>:<sig>
 */
export function signIdentityQr(userId: string, matricule: string): string {
  const body = `CE_ID:${userId}:${matricule}`;
  const sig = hmacSign(body);
  return `${body}:${sig}`;
}

export function verifyIdentityQr(code: string): { userId: string; matricule: string } | null {
  const parts = code.trim().split(':');
  if (parts.length !== 4 || parts[0] !== 'CE_ID') return null;
  const [, userId, matricule, sig] = parts;
  const body = `CE_ID:${userId}:${matricule}`;
  const expected = hmacSign(body);
  if (!timingSafeEqualStr(sig, expected)) return null;
  return { userId, matricule };
}
