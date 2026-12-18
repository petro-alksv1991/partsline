import logger from '@/lib/logger'
import { deleteFromS3, keyFromPublicUrl } from '@/lib/s3'

const PREFIX = 'dossier/'

/** S3-ключ зображення досьє або null, якщо URL не з папки dossier/. */
export function dossierImageKey(url: string): string | null {
  const key = keyFromPublicUrl(url)
  if (!key?.startsWith(PREFIX) || key.includes('..')) return null
  return key
}

export async function deleteDossierImages(urls: string[]) {
  await Promise.all(
    urls.map(async (url) => {
      const key = dossierImageKey(url)
      if (!key) return
      try {
        await deleteFromS3(key)
      } catch (e) {
        logger.error(
          { error: e instanceof Error ? e.message : e, params: { key } },
          'Delete dossier image failed',
        )
      }
    }),
  )
}
