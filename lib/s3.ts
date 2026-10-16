import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

const endpoint = process.env.DO_SPACES_ENDPOINT!;
const accessKeyId = process.env.DO_SPACES_KEY!;
const secretAccessKey = process.env.DO_SPACES_SECRET!;
export const bucket = process.env.DO_SPACES_BUCKET!;
export const region = process.env.DO_SPACES_REGION!;

export const s3 = new S3Client({
    endpoint,
    region: region, // для MinIO обов'язково, для DO Spaces — замінити на свій регіон
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true, // потрібно для MinIO і DO Spaces з кастомним endpoint
});

export function buildPublicUrl(key: string): string {
    return `${endpoint}/${bucket}/${key}`;
}

export function keyFromPublicUrl(url: string): string | null {
    const prefix = `${endpoint}/${bucket}/`;
    return url.startsWith(prefix) ? url.slice(prefix.length) : null;
}

export async function uploadToS3(
    key: string,
    buffer: Buffer,
    contentType: string,
): Promise<string> {
    await s3.send(
        new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: buffer,
            ContentType: contentType,
            ACL: 'public-read',
        }),
    );
    return buildPublicUrl(key);
}

export async function deleteFromS3(key: string): Promise<void> {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
