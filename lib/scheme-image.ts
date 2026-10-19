import logger from '@/lib/logger'
import { deleteFromS3, keyFromPublicUrl } from '@/lib/s3'

export async function deleteSchemeImage(url: string) {
  const key = keyFromPublicUrl(url)
  if (!key?.startsWith('schemes/')) return
  try {
    await deleteFromS3(key)
  } catch (e) {
    logger.error(
      { error: e instanceof Error ? e.message : e, params: { key } },
      'Delete scheme image failed',
    )
  }
}

export async function deleteSchemeImages(urls: string[]) {
  await Promise.all(urls.map((url) => deleteSchemeImage(url)))
}
