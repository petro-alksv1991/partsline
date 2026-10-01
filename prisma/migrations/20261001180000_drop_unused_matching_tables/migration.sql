/*
  Warnings:

  - You are about to drop the `ProductKtypeOverride` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ProductRiskFlag` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ArticleCriteriaCache` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `MatchingFallbackLog` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `MatchingGateLog` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "ProductKtypeOverride" DROP CONSTRAINT "ProductKtypeOverride_productId_fkey";

-- DropForeignKey
ALTER TABLE "ProductRiskFlag" DROP CONSTRAINT "ProductRiskFlag_productId_fkey";

-- DropTable
DROP TABLE "ProductKtypeOverride";

-- DropTable
DROP TABLE "ProductRiskFlag";

-- DropTable
DROP TABLE "ArticleCriteriaCache";

-- DropTable
DROP TABLE "MatchingFallbackLog";

-- DropTable
DROP TABLE "MatchingGateLog";

-- DropEnum
DROP TYPE "KtypeOverrideStatus";
