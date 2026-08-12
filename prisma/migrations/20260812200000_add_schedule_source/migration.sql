-- CreateEnum
CREATE TYPE "ScheduleSource" AS ENUM ('ADMIN', 'CLIENT');

-- AlterTable
ALTER TABLE "Schedule" ADD COLUMN     "source" "ScheduleSource" NOT NULL DEFAULT 'ADMIN';

-- Backfill: раніше походження запису визначалось через serviceTypeId
-- (NULL = доданий адміном, заповнений = заявка клієнта з онлайн-форми).
UPDATE "Schedule" SET "source" = 'CLIENT' WHERE "serviceTypeId" IS NOT NULL;

-- CreateIndex
CREATE INDEX "Schedule_source_idx" ON "Schedule"("source");
