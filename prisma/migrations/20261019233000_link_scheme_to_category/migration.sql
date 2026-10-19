-- AlterTable
ALTER TABLE "Scheme" ADD COLUMN "categoryId" INTEGER;

-- CreateIndex
CREATE INDEX "Scheme_categoryId_idx" ON "Scheme"("categoryId");

-- AddForeignKey
ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
