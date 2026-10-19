-- AlterTable
ALTER TABLE "Scheme" ADD COLUMN "schemeCarId" INTEGER NOT NULL;

-- CreateIndex
CREATE INDEX "Scheme_schemeCarId_idx" ON "Scheme"("schemeCarId");

-- AddForeignKey
ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_schemeCarId_fkey" FOREIGN KEY ("schemeCarId") REFERENCES "SchemeCar"("id") ON DELETE CASCADE ON UPDATE CASCADE;
