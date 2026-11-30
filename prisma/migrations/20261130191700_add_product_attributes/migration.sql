-- CreateTable
CREATE TABLE "ProductAttribute" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductAttribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductAttributeTerm" (
    "id" SERIAL NOT NULL,
    "attributeId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductAttributeTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductAttributeAssignment" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "attributeId" INTEGER NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductAttributeAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductAttributeSelection" (
    "assignmentId" INTEGER NOT NULL,
    "termId" INTEGER NOT NULL,

    CONSTRAINT "ProductAttributeSelection_pkey" PRIMARY KEY ("assignmentId","termId")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductAttribute_slug_key" ON "ProductAttribute"("slug");

-- CreateIndex
CREATE INDEX "ProductAttribute_name_idx" ON "ProductAttribute"("name");

-- CreateIndex
CREATE INDEX "ProductAttributeTerm_attributeId_sort_idx" ON "ProductAttributeTerm"("attributeId", "sort");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAttributeTerm_attributeId_slug_key" ON "ProductAttributeTerm"("attributeId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAttributeTerm_attributeId_name_key" ON "ProductAttributeTerm"("attributeId", "name");

-- CreateIndex
CREATE INDEX "ProductAttributeAssignment_attributeId_idx" ON "ProductAttributeAssignment"("attributeId");

-- CreateIndex
CREATE INDEX "ProductAttributeAssignment_productId_idx" ON "ProductAttributeAssignment"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAttributeAssignment_productId_attributeId_key" ON "ProductAttributeAssignment"("productId", "attributeId");

-- CreateIndex
CREATE INDEX "ProductAttributeSelection_termId_idx" ON "ProductAttributeSelection"("termId");

-- AddForeignKey
ALTER TABLE "ProductAttributeTerm" ADD CONSTRAINT "ProductAttributeTerm_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "ProductAttribute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttributeAssignment" ADD CONSTRAINT "ProductAttributeAssignment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttributeAssignment" ADD CONSTRAINT "ProductAttributeAssignment_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "ProductAttribute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttributeSelection" ADD CONSTRAINT "ProductAttributeSelection_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ProductAttributeAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttributeSelection" ADD CONSTRAINT "ProductAttributeSelection_termId_fkey" FOREIGN KEY ("termId") REFERENCES "ProductAttributeTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
