-- CreateTable
CREATE TABLE "MaintenanceCategory" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MaintenanceCategory_id_idx" ON "MaintenanceCategory"("id");

-- CreateIndex
CREATE INDEX "MaintenanceCategory_parentId_idx" ON "MaintenanceCategory"("parentId");

-- AddForeignKey
ALTER TABLE "MaintenanceCategory" ADD CONSTRAINT "MaintenanceCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "MaintenanceCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
