-- CreateTable
CREATE TABLE "DossierMaintenance" (
    "id" SERIAL NOT NULL,
    "dossierId" INTEGER NOT NULL,
    "performedAt" TIMESTAMP(3) NOT NULL,
    "mileage" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DossierMaintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DossierWork" (
    "id" SERIAL NOT NULL,
    "dossierMaintenanceId" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DossierWork_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DossierMaintenance_dossierId_idx" ON "DossierMaintenance"("dossierId");

-- CreateIndex
CREATE INDEX "DossierMaintenance_performedAt_idx" ON "DossierMaintenance"("performedAt");

-- CreateIndex
CREATE INDEX "DossierWork_dossierMaintenanceId_idx" ON "DossierWork"("dossierMaintenanceId");

-- AddForeignKey
ALTER TABLE "DossierMaintenance" ADD CONSTRAINT "DossierMaintenance_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "Dossier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DossierWork" ADD CONSTRAINT "DossierWork_dossierMaintenanceId_fkey" FOREIGN KEY ("dossierMaintenanceId") REFERENCES "DossierMaintenance"("id") ON DELETE CASCADE ON UPDATE CASCADE;
