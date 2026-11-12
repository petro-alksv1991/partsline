import { keyFromPublicUrl } from '@/lib/s3';

const PREFIX = 'Manufacturer/';

export function manufacturerImageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const key = keyFromPublicUrl(url);
  if (!key?.startsWith(PREFIX) || key.includes('..')) return null;
  return key;
}
