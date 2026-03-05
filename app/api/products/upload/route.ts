// app/api/products/upload/route.ts

import { NextResponse } from 'next/server';
import path from 'path';
import { FileUpload } from '@/utils/file-upload.utils';
import { uploadToS3, deleteFromS3 } from '@/lib/s3';

export const runtime = 'nodejs';

export async function POST(req: Request) {
    const maxSize = 10 * 1024 * 1024; // 10MB
    const form = await req.formData();
    const file = form.get('file');

    if (!(file instanceof File)) {
        return NextResponse.json({ message: 'Файл не передано' }, { status: 400 });
    }

    if (!file.type.startsWith('image/')) {
        return NextResponse.json({ message: 'Дозволені лише зображення' }, { status: 400 });
    }

    if (file.size > maxSize) {
        return NextResponse.json({ message: 'Файл завеликий (макс. 10MB)' }, { status: 400 });
    }

    const origName = FileUpload.sanitizeFilename(file.name || 'image.jpg');
    const ext = path.extname(origName) || '.jpg';
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
    const key = `products/${filename}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const url = await uploadToS3(key, buffer, file.type);

    return NextResponse.json({ url });
}

export async function DELETE(req: Request) {
    const body = await req.json();

    // body.path — повний URL (http://...) або S3-ключ (products/filename.jpg)
    const rawPath: string = body.path ?? '';
    const resolvedKey = rawPath.startsWith('http')
        ? new URL(rawPath).pathname.replace(/^\/[^/]+\//, '') // видаляємо /bucket/
        : rawPath.replace(/^\//, '');

    if (!resolvedKey) {
        return NextResponse.json({ message: 'Шлях не вказано' }, { status: 400 });
    }

    await deleteFromS3(resolvedKey);
    return NextResponse.json({ message: 'Файл успішно видалено' });
}
