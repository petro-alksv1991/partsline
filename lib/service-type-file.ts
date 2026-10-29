import logger from '@/lib/logger'
import { deleteFromS3, keyFromPublicUrl } from '@/lib/s3'

const PREFIX = 'service-type/'

export function serviceTypeFileKey(url: string | null | undefined): string | null {
  if (!url) return null
  const key = keyFromPublicUrl(url)
  if (!key?.startsWith(PREFIX) || key.includes('..')) return null
  return key
}

export async function deleteServiceTypeFile(url: string | null | undefined) {
  const key = serviceTypeFileKey(url)
  if (!key) return
  try {
    await deleteFromS3(key)
  } catch (e) {
    logger.error(
      { error: e instanceof Error ? e.message : e, params: { key } },
      'Delete service type file failed',
    )
  }
}
