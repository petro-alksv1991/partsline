-- CreateEnum
CREATE TYPE "ProductSide" AS ENUM ('FRONT_LEFT', 'FRONT_RIGHT', 'REAR_LEFT', 'REAR_RIGHT', 'REAR', 'FRONT', 'LEFT', 'RIGHT');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "sides" "ProductSide"[] NOT NULL DEFAULT ARRAY[]::"ProductSide"[];
