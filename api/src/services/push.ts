import crypto from 'crypto';
import fs from 'fs';
import { getEnv } from '../config/env';
import { Device } from '../models/Device';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedServiceAccount: ServiceAccount | null | undefined;
let cachedToken: { accessToken: string; expiresAtMs: number } | null = null;

function loadServiceAccount(): ServiceAccount | null {
  if (cachedServiceAccount !== undefined) return cachedServiceAccount;
  const path = getEnv().FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!path || !fs.existsSync(path)) {
    cachedServiceAccount = null;
    return null;
  }
  try {
    const raw = fs.readFileSync(path, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServiceAccount>;
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      cachedServiceAccount = null;
      return null;
    }
    cachedServiceAccount = {
      project_id: parsed.project_id,
      client_email: parsed.client_email,
      private_key: parsed.private_key,
    };
    return cachedServiceAccount;
  } catch {
    cachedServiceAccount = null;
    return null;
  }
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedToken && Date.now() < cachedToken.expiresAtMs) {
    return cachedToken.accessToken;
  }

  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );

  const signInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signInput);
  const signature = base64Url(signer.sign(sa.private_key));
  const jwt = `${signInput}.${signature}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!res.ok) {
    throw new Error(`FCM OAuth2 error (${res.status})`);
  }

  const json = (await res.json()) as { access_token: string; expires_in?: number };
  const ttlMs = ((json.expires_in ?? 3600) - 300) * 1000;
  cachedToken = {
    accessToken: json.access_token,
    expiresAtMs: Date.now() + Math.max(ttlMs, 60_000),
  };
  return json.access_token;
}

/**
 * EF-30 : Envoie une notification push FCM HTTP v1 à tous les appareils enregistrés d'un élève
 * lorsque sa commande passe à "ready". Silencieux si Firebase n'est pas configuré.
 */
export async function sendOrderReadyPush(params: {
  userId: string;
  orderId: string;
  dishName: string;
  slotLabel?: string;
}): Promise<void> {
  if (getEnv().NODE_ENV === 'test') return;

  const sa = loadServiceAccount();
  if (!sa) return;

  const devices = await Device.find({ userId: params.userId }).lean();
  if (devices.length === 0) return;

  try {
    const accessToken = await getAccessToken(sa);
    const url = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

    await Promise.all(
      devices.map(async (device) => {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token: device.fcmToken,
                notification: {
                  title: 'Votre repas est prêt !',
                  body: params.slotLabel
                    ? `${params.dishName} (${params.slotLabel}) vous attend au guichet.`
                    : `${params.dishName} vous attend au guichet.`,
                },
                data: {
                  type: 'order_ready',
                  orderId: params.orderId,
                },
              },
            }),
          });

          if (res.status === 404 || res.status === 410) {
            await Device.deleteOne({ _id: device._id });
          }
        } catch {
          // Ne jamais faire échouer la requête métier sur une erreur push
        }
      }),
    );
  } catch (err) {
    console.warn('FCM push skipped:', err instanceof Error ? err.message : err);
  }
}
