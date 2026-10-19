-- codeNorm: крос-код маркера без символів, лише A-Z і цифри.

ALTER TABLE "SchemeMarkerCrossCode" ADD COLUMN "codeNorm" TEXT NOT NULL DEFAULT '';

UPDATE "SchemeMarkerCrossCode"
SET "codeNorm" = regexp_replace(upper("crossCode"), '[^A-Z0-9]', '', 'g');

CREATE INDEX "SchemeMarkerCrossCode_codeNorm_idx" ON "SchemeMarkerCrossCode"("codeNorm");
