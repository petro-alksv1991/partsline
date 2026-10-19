-- Нормалізований крос-код: лише A–Z і цифри, верхній регістр.

ALTER TABLE "SchemeMarkerCrossCode" ADD COLUMN "normalized" TEXT NOT NULL DEFAULT '';

UPDATE "SchemeMarkerCrossCode"
SET "normalized" = upper(regexp_replace("crossCode", '[^A-Za-z0-9]', '', 'g'));

CREATE INDEX "SchemeMarkerCrossCode_normalized_idx" ON "SchemeMarkerCrossCode"("normalized");
