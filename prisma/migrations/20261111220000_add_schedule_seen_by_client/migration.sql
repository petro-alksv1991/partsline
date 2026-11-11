-- AlterTable
ALTER TABLE "Schedule" ADD COLUMN "seenByClient" BOOLEAN NOT NULL DEFAULT false;

-- Existing appointments must not trigger a notification for every user.
UPDATE "Schedule" SET "seenByClient" = true;
