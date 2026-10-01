// Env factices AVANT tout import applicatif : lib/prisma construit l'adapter à l'import
// (DATABASE_URL requis) et lib/matching/config résout les flags à la première lecture.
// Aucune connexion réelle : les tests ne touchent ni la DB ni TecDoc.
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.TECDOC_API_KEY ??= 'test-key';
process.env.TECDOC_PROVIDER_ID ??= '0';
