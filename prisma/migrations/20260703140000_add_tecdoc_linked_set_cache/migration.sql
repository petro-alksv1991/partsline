-- MATCHING_V2 : cache versionné du set d'articles liés TecDoc (P∪M). ADDITIF (aucun drop/rename).
CREATE TABLE "TecdocLinkedSetCache" (
    "id" SERIAL NOT NULL,
    "cacheKey" TEXT NOT NULL,
    "kType" INTEGER NOT NULL,
    "nodeIds" TEXT NOT NULL,
    "tecdocVersion" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TecdocLinkedSetCache_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TecdocLinkedSetCache_cacheKey_key" ON "TecdocLinkedSetCache"("cacheKey");
CREATE INDEX "TecdocLinkedSetCache_kType_idx" ON "TecdocLinkedSetCache"("kType");
CREATE INDEX "TecdocLinkedSetCache_createdAt_idx" ON "TecdocLinkedSetCache"("createdAt");
