import { toSmsDestination, type SmsDelivery } from './appointment-sms';

type SmsFactorBody = {
  status?: number;
  message?: string;
  ticket?: string | number;
  sent?: number;
};

export function buildSmsFactorRequest(input: {
  smsUrl: string;
  sender: string;
  token?: string;
  to: string;
  text: string;
}): { url: string; headers: Record<string, string> } | { error: string } {
  if (!input.sender) return { error: 'SMS_SENDER is missing' };

  let url: URL;
  try {
    url = new URL(input.smsUrl);
  } catch {
    return { error: 'SMS_URL is invalid' };
  }

  const tokenInUrl = url.searchParams.has('token');
  if (!input.token && !tokenInUrl) return { error: 'SMS_TOKEN is missing' };

  url.searchParams.set('text', input.text);
  url.searchParams.set('to', input.to);
  url.searchParams.set('sender', input.sender);
  url.searchParams.set('pushtype', 'alert');

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (input.token) headers.Authorization = `Bearer ${input.token}`;

  return { url: url.toString(), headers };
}

export function interpretSmsFactorResponse(httpStatus: number, body: unknown): SmsDelivery {
  if (!body || typeof body !== 'object') {
    return { ok: false, reason: `SMS provider HTTP ${httpStatus}` };
  }

  const payload = body as SmsFactorBody;
  const ticket = payload.ticket == null ? undefined : String(payload.ticket);

  // -8: campaign is in moderation and will still be sent. Do not retry.
  if (payload.status === -8) return { ok: true, ticket };

  if (payload.status === 1) {
    if (typeof payload.sent === 'number' && payload.sent < 1) {
      return { ok: false, reason: 'SMS provider accepted the request but sent nothing' };
    }
    return { ok: true, ticket };
  }

  return {
    ok: false,
    reason: `SMS provider status ${payload.status ?? 'unknown'}`,
  };
}

export async function sendSms(phone: string, text: string): Promise<SmsDelivery> {
  const destination = toSmsDestination(phone);
  if (!destination) return { ok: false, reason: 'Invalid phone number' };

  const request = buildSmsFactorRequest({
    smsUrl: process.env.SMS_URL ?? '',
    sender: process.env.SMS_SENDER ?? '',
    token: process.env.SMS_TOKEN,
    to: destination,
    text,
  });
  if ('error' in request) return { ok: false, reason: request.error };

  try {
    const response = await fetch(request.url, {
      method: 'GET',
      headers: request.headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const body: unknown = await response.json().catch(() => null);
    return interpretSmsFactorResponse(response.status, body);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'SMS request failed';
    return { ok: false, reason };
  }
}
