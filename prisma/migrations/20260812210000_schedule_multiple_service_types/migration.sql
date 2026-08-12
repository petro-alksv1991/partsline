-- CreateTable
CREATE TABLE "_ScheduleToServiceType" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_ScheduleToServiceType_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_ScheduleToServiceType_B_index" ON "_ScheduleToServiceType"("B");

-- AddForeignKey
ALTER TABLE "_ScheduleToServiceType" ADD CONSTRAINT "_ScheduleToServiceType_A_fkey" FOREIGN KEY ("A") REFERENCES "Schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ScheduleToServiceType" ADD CONSTRAINT "_ScheduleToServiceType_B_fkey" FOREIGN KEY ("B") REFERENCES "ServiceType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: існуючі записи мали один serviceTypeId — переносимо його в many-to-many.
INSERT INTO "_ScheduleToServiceType" ("A", "B")
SELECT "id", "serviceTypeId"
FROM "Schedule"
WHERE "serviceTypeId" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "Schedule" DROP CONSTRAINT "Schedule_serviceTypeId_fkey";

-- AlterTable
ALTER TABLE "Schedule" DROP COLUMN "serviceTypeId";
