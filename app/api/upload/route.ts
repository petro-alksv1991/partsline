// app/api/upload/route.ts
import { NextResponse } from 'next/server';
import path from 'path';
import { uploadToS3, deleteFromS3 } from '@/lib/s3';
import {
  isAllowedManufacturerImage,
  MANUFACTURER_IMAGE_ERROR,
} from '@/lib/manufacturer-image-file';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

const ALLOWED_FOLDERS = new Set([
  'categories',
  'dossier',
  'maintenance',
  'maintenance-category',
  'Manufacturer',
  'products',
  'schemes',
  'service-type',
]);

function sanitizeFilename(name: string) {
  const base = path.basename(name).replace(/\s+/g, '-').replace(/[^a-zA-Z0-9._-]/g, '');
  const dot = base.lastIndexOf('.');
  if (dot === -1) return base;
  return `${base.slice(0, dot).slice(0, 80)}${base.slice(dot)}`;
}

function resolveUploadFolder(raw: FormDataEntryValue | null): string {
  if (typeof raw !== 'string') return 'categories';
  const folder = raw.trim().replace(/^\/+|\/+$/g, '');
  return ALLOWED_FOLDERS.has(folder) ? folder : 'categories';
}

function resolveS3Key(rawPath: string): string {
  return rawPath.startsWith('http')
    ? new URL(rawPath).pathname.replace(/^\/[^/]+\//, '')
    : rawPath.replace(/^\//, '');
}

function isAllowedS3Key(key: string): boolean {
  const folder = key.split('/')[0];
  return ALLOWED_FOLDERS.has(folder);
}

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/upload' });
  const form = await req.formData();
  const file = form.get('file');
  const folder = resolveUploadFolder(form.get('folder'));

  log.info({ params: { folder, fileType: file instanceof File ? file.type : null, fileSize: file instanceof File ? file.size : null } }, 'Upload image');

  if (!(file instanceof File)) {
    log.error({ error: 'File not provided' }, 'Upload failed');
    return NextResponse.json({ error: 'Файл не передано' }, { status: 400 });
  }
  if (!file.type.startsWith('image/')) {
    log.error({ error: 'Not an image', params: { fileType: file.type, folder } }, 'Upload failed');
    return NextResponse.json({ error: 'Дозволені лише зображення' }, { status: 400 });
  }
  if ((folder === 'Manufacturer' || folder === 'dossier') && !isAllowedManufacturerImage(file.name, file.type)) {
    log.error({ error: 'Unsupported manufacturer image', params: { fileType: file.type, fileName: file.name } }, 'Upload failed');
    return NextResponse.json({ error: MANUFACTURER_IMAGE_ERROR }, { status: 400 });
  }

  const maxSize = 15 * 1024 * 1024; // 15MB
  if (file.size > maxSize) {
    log.error({ error: 'File too large', params: { fileSize: file.size } }, 'Upload failed');
    return NextResponse.json({ error: 'Файл завеликий (макс. 15MB)' }, { status: 400 });
  }

  try {
    const origName = sanitizeFilename(file.name || 'image.jpg');
    const ext = path.extname(origName) || '.jpg';
    const filename =`${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
    const key = `${folder}/${filename}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const url = await uploadToS3(key, buffer, file.type);

    log.info({ result: { url, key } }, 'Image uploaded');
    return NextResponse.json({ url });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Upload to S3 failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const log = logger.child({ handler: 'DELETE /api/upload' });

  try {
    const body = await req.json();
    const rawPath: string = body.path ?? '';
    log.info({ params: { path: rawPath } }, 'Delete uploaded image');

    const resolvedKey = resolveS3Key(rawPath);
    if (!resolvedKey) {
      log.error({ error: 'No path provided' }, 'Delete failed');
      return NextResponse.json({ error: 'Шлях не вказано' }, { status: 400 });
    }

    if (!isAllowedS3Key(resolvedKey)) {
      log.error({ error: 'Forbidden key', params: { key: resolvedKey } }, 'Delete failed');
      return NextResponse.json({ error: 'Недозволений шлях до файлу' }, { status: 403 });
    }

    await deleteFromS3(resolvedKey);
    log.info({ result: { key: resolvedKey } }, 'Image deleted');
    return NextResponse.json({ message: 'Файл успішно видалено' });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Delete from S3 failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
