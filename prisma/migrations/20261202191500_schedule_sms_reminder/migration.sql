-- AlterTable
ALTER TABLE "Schedule" ADD COLUMN "acceptedAt" TIMESTAMP(3);
ALTER TABLE "Schedule" ADD COLUMN "reminderSmsSentAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Schedule_status_startDate_idx" ON "Schedule"("status", "startDate");

-- Appointments that already exist must not receive any SMS.
-- New rows keep the default and can be texted.
ALTER TABLE "Schedule" ADD COLUMN "smsEnabled" BOOLEAN NOT NULL DEFAULT true;
UPDATE "Schedule" SET "smsEnabled" = false;
