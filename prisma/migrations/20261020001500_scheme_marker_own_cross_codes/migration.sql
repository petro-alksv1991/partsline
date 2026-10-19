-- Крос-код маркера стає власним текстом. Існуючі звʼязки зберігають текст із ProductCrossCode.

ALTER TABLE "SchemeMarkerCrossCode" ADD COLUMN "crossCode" TEXT;

UPDATE "SchemeMarkerCrossCode" AS link
SET "crossCode" = pc."crossCode"
FROM "ProductCrossCode" AS pc
WHERE link."crossCodeId" = pc."id";

DELETE FROM "SchemeMarkerCrossCode" AS newer
USING "SchemeMarkerCrossCode" AS older
WHERE newer."markerId" = older."markerId"
  AND newer."crossCode" IS NOT NULL
  AND newer."crossCode" = older."crossCode"
  AND newer."crossCodeId" > older."crossCodeId";

DELETE FROM "SchemeMarkerCrossCode" WHERE "crossCode" IS NULL;

ALTER TABLE "SchemeMarkerCrossCode" ALTER COLUMN "crossCode" SET NOT NULL;

ALTER TABLE "SchemeMarkerCrossCode" DROP CONSTRAINT "SchemeMarkerCrossCode_crossCodeId_fkey";

DROP INDEX "SchemeMarkerCrossCode_crossCodeId_idx";

ALTER TABLE "SchemeMarkerCrossCode" DROP CONSTRAINT "SchemeMarkerCrossCode_pkey";

ALTER TABLE "SchemeMarkerCrossCode" DROP COLUMN "crossCodeId";

ALTER TABLE "SchemeMarkerCrossCode" ADD COLUMN "id" SERIAL NOT NULL;

ALTER TABLE "SchemeMarkerCrossCode" ADD CONSTRAINT "SchemeMarkerCrossCode_pkey" PRIMARY KEY ("id");

CREATE UNIQUE INDEX "SchemeMarkerCrossCode_markerId_crossCode_key" ON "SchemeMarkerCrossCode"("markerId", "crossCode");

CREATE INDEX "SchemeMarkerCrossCode_markerId_idx" ON "SchemeMarkerCrossCode"("markerId");
