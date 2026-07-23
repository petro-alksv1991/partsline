-- MATCHING_T2_GATE : cache persistant des critères dimensionnels par legacyArticleId. ADDITIF (aucun drop/rename).
CREATE TABLE "ArticleCriteriaCache" (
    "id" SERIAL NOT NULL,
    "cacheKey" TEXT NOT NULL,
    "legacyArticleId" INTEGER NOT NULL,
    "tecdocVersion" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArticleCriteriaCache_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ArticleCriteriaCache_cacheKey_key" ON "ArticleCriteriaCache"("cacheKey");
CREATE INDEX "ArticleCriteriaCache_legacyArticleId_idx" ON "ArticleCriteriaCache"("legacyArticleId");
CREATE INDEX "ArticleCriteriaCache_createdAt_idx" ON "ArticleCriteriaCache"("createdAt");
