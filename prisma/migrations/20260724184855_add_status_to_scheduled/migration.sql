/*
  Warnings:

  - You are about to drop the column `status` on the `ServiceType` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "ScheduleStatus" AS ENUM ('ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "Schedule" ADD COLUMN     "status" "ScheduleStatus";

-- AlterTable
ALTER TABLE "ServiceType" DROP COLUMN "status";

-- DropEnum
DROP TYPE "ServiceTypeStatus";
