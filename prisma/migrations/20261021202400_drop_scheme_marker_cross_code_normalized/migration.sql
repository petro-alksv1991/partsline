-- SchemeMarkerCrossCode.normalized is unused. Drop the index, then the column;
-- any values already stored in it are removed with the column.

DROP INDEX "SchemeMarkerCrossCode_normalized_idx";

ALTER TABLE "SchemeMarkerCrossCode" DROP COLUMN "normalized";
