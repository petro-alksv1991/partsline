-- CreateEnum
CREATE TYPE "SchemeMarkerSide" AS ENUM ('L', 'R');

-- AlterTable
ALTER TABLE "SchemeMarker" ADD COLUMN "side" "SchemeMarkerSide";
