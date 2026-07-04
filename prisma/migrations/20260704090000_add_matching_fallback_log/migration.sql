-- SENSIBLE_V2 (P2) : journal des fallback du filtre GENERIC_IDS (0 article filtré → repli OE_BRAND).
-- Signal de couverture manquante (curation/nœud). ADDITIF (aucun drop/rename).
CREATE TABLE "MatchingFallbackLog" (
    "bucket" TEXT NOT NULL,
    "kType" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "genericIds" TEXT NOT NULL,
    "nodeIds" TEXT NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MatchingFallbackLog_pkey" PRIMARY KEY ("bucket")
);
CREATE INDEX "MatchingFallbackLog_slug_idx" ON "MatchingFallbackLog"("slug");
CREATE INDEX "MatchingFallbackLog_hits_idx" ON "MatchingFallbackLog"("hits");
