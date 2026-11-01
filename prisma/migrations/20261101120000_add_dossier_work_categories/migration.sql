-- CreateTable
CREATE TABLE "_DossierWorkToMaintenanceCategory" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_DossierWorkToMaintenanceCategory_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_DossierWorkToMaintenanceCategory_B_index" ON "_DossierWorkToMaintenanceCategory"("B");

-- AddForeignKey
ALTER TABLE "_DossierWorkToMaintenanceCategory" ADD CONSTRAINT "_DossierWorkToMaintenanceCategory_A_fkey" FOREIGN KEY ("A") REFERENCES "DossierWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DossierWorkToMaintenanceCategory" ADD CONSTRAINT "_DossierWorkToMaintenanceCategory_B_fkey" FOREIGN KEY ("B") REFERENCES "MaintenanceCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
