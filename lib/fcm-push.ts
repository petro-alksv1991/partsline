import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

/** Firebase Cloud Messaging (HTTP v1) через firebase-admin — і для Android, і для iOS (через APNs). */
const BATCH_SIZE = 500;

/** Коди помилок FCM, після яких токен більше не дійсний. */
const STALE_TOKEN_ERRORS = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

const log = logger.child({ module: 'fcm-push' });

export type PushMessage = {
  title: string;
  body: string;
  /** FCM приймає в data лише рядки. */
  data?: Record<string, string>;
};

export function isFcmToken(token: string): boolean {
  return token.length >= 20 && token.length <= 4096 && !/\s/.test(token);
}

let app: App | null | undefined;

/**
 * Сервісний акаунт Firebase з env: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY.
 * Без них пуші вимкнені (null), решта коду працює як звичайно.
 */
function firebaseApp(): App | null {
  if (app !== undefined) return app;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) {
    log.warn('Firebase credentials are not set, push notifications are disabled');
    app = null;
    return app;
  }
  app = getApps()[0] ?? initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  return app;
}

/** Надсилає одне повідомлення на всі токени. Токени, які FCM вважає недійсними, видаляються. */
export async function sendPush(tokens: string[], message: PushMessage): Promise<{ sent: number; failed: number }> {
  const valid = [...new Set(tokens)].filter(isFcmToken);
  const firebase = valid.length ? firebaseApp() : null;
  if (!firebase) return { sent: 0, failed: 0 };

  const messaging = getMessaging(firebase);
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < valid.length; i += BATCH_SIZE) {
    const batch = valid.slice(i, i + BATCH_SIZE);
    try {
      const result = await messaging.sendEachForMulticast({
        tokens: batch,
        notification: { title: message.title, body: message.body },
        data: message.data,
        android: { priority: 'high', notification: { sound: 'default' } },
        apns: { payload: { aps: { sound: 'default' } } },
      });
      sent += result.successCount;
      failed += result.failureCount;

      const stale: string[] = [];
      result.responses.forEach((response, index) => {
        if (response.success) return;
        const code = response.error?.code;
        if (code && STALE_TOKEN_ERRORS.has(code)) stale.push(batch[index]);
        else log.warn({ code, message: response.error?.message }, 'FCM send error');
      });
      if (stale.length) await prisma.pushToken.deleteMany({ where: { token: { in: stale } } });
    } catch (error) {
      failed += batch.length;
      log.error({ error: error instanceof Error ? error.message : String(error) }, 'FCM request failed');
    }
  }

  return { sent, failed };
}
