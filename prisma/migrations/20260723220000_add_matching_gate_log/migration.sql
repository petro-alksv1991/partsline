-- Observabilité v4_1 : journal des masquages par gate (strict_scoped_hidden / t2_dimension_mismatch).
-- Sert la surveillance post-flip (catégorie anormalement gatée = candidat FN → explain → allowlist).
-- ADDITIF (aucun drop/rename) ; écrit fire-and-forget, jamais sur le chemin de décision.
CREATE TABLE "MatchingGateLog" (
    "bucket" TEXT NOT NULL,
    "kType" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "sampleSkus" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MatchingGateLog_pkey" PRIMARY KEY ("bucket")
);
CREATE INDEX "MatchingGateLog_slug_idx" ON "MatchingGateLog"("slug");
CREATE INDEX "MatchingGateLog_reason_idx" ON "MatchingGateLog"("reason");
CREATE INDEX "MatchingGateLog_hits_idx" ON "MatchingGateLog"("hits");
