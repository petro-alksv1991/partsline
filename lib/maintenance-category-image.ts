import { keyFromPublicUrl } from '@/lib/s3';

const PREFIX = 'maintenance-category/';

export function maintenanceCategoryImageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const key = keyFromPublicUrl(url);
  if (!key?.startsWith(PREFIX) || key.includes('..')) return null;
  return key;
}
