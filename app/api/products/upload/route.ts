// app/api/products/upload/route.ts

import { NextResponse } from 'next/server';
import path from 'path';
import { FileUpload } from '@/utils/common/file-upload.utils';
import { uploadToS3, deleteFromS3 } from '@/lib/s3';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/products/upload' });
  const maxSize = 15 * 1024 * 1024; // 15MB
  const form = await req.formData();
  const file = form.get('file');

  log.info({ params: { fileType: file instanceof File ? file.type : null, fileSize: file instanceof File ? file.size : null } }, 'Upload product image');

  if (!(file instanceof File)) {
    log.error({ error: 'File not provided' }, 'Upload failed');
    return NextResponse.json({ message: 'Файл не передано' }, { status: 400 });
  }

  if (!file.type.startsWith('image/')) {
    log.error({ error: 'Not an image', params: { fileType: file.type } }, 'Upload failed');
    return NextResponse.json({ message: 'Дозволені лише зображення' }, { status: 400 });
  }

  if (file.size > maxSize) {
    log.error({ error: 'File too large', params: { fileSize: file.size } }, 'Upload failed');
    return NextResponse.json({ message: 'Файл завеликий (макс. 15MB)' }, { status: 400 });
  }

  try {
    const origName = FileUpload.sanitizeFilename(file.name || 'image.jpg');
    const ext = path.extname(origName) || '.jpg';
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
    const key = `products/${filename}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const url = await uploadToS3(key, buffer, file.type);

    log.info({ result: { url, key } }, 'Product image uploaded');
    return NextResponse.json({ url });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Upload to S3 failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const log = logger.child({ handler: 'DELETE /api/products/upload' });
  try {
    const body = await req.json();
    const rawPath: string = body.path ?? '';
    log.info({ params: { path: rawPath } }, 'Delete product image');

    const resolvedKey = rawPath.startsWith('http')
      ? new URL(rawPath).pathname.replace(/^\/[^/]+\//, '')
      : rawPath.replace(/^\//, '');

    if (!resolvedKey) {
      log.error({ error: 'No path provided' }, 'Delete failed');
      return NextResponse.json({ message: 'Шлях не вказано' }, { status: 400 });
    }

    await deleteFromS3(resolvedKey);
    log.info({ result: { key: resolvedKey } }, 'Product image deleted');
    return NextResponse.json({ message: 'Файл успішно видалено' });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Delete product image failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
