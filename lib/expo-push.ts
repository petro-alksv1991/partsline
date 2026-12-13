import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

/** Expo Push API: https://docs.expo.dev/push-notifications/sending-notifications/ */
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH_SIZE = 100;
const TOKEN_RE = /^Expo(nent)?PushToken\[[^\]]+\]$/;

const log = logger.child({ module: 'expo-push' });

export type PushMessage = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  channelId?: string;
};

type PushTicket =
  | { status: 'ok'; id: string }
  | { status: 'error'; message: string; details?: { error?: string } };

export function isExpoPushToken(token: string): boolean {
  return TOKEN_RE.test(token);
}

/** Надсилає одне повідомлення на всі токени. Токени, які Expo вважає недійсними, видаляються. */
export async function sendExpoPush(tokens: string[], message: PushMessage): Promise<{ sent: number; failed: number }> {
  const valid = [...new Set(tokens)].filter(isExpoPushToken);
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < valid.length; i += BATCH_SIZE) {
    const batch = valid.slice(i, i + BATCH_SIZE);
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };
      if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;

      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(
          batch.map((to) => ({ to, sound: 'default', priority: 'high', ...message })),
        ),
        signal: AbortSignal.timeout(10_000),
      });
      const json = (await response.json().catch(() => null)) as { data?: PushTicket[]; errors?: unknown } | null;

      if (!response.ok || !Array.isArray(json?.data)) {
        failed += batch.length;
        log.error({ status: response.status, errors: json?.errors }, 'Expo push request failed');
        continue;
      }

      const stale: string[] = [];
      json.data.forEach((ticket, index) => {
        if (ticket.status === 'ok') {
          sent += 1;
          return;
        }
        failed += 1;
        if (ticket.details?.error === 'DeviceNotRegistered') stale.push(batch[index]);
        log.warn({ error: ticket.details?.error, message: ticket.message }, 'Expo push ticket error');
      });

      if (stale.length) await prisma.pushToken.deleteMany({ where: { token: { in: stale } } });
    } catch (error) {
      failed += batch.length;
      log.error({ error: error instanceof Error ? error.message : String(error) }, 'Expo push send threw');
    }
  }

  return { sent, failed };
}
