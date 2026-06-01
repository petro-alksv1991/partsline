-- CreateTable
CREATE TABLE "Dossier" (
    "id" SERIAL NOT NULL,
    "carBrand" TEXT NOT NULL,
    "carNumber" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dossier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Dossier_carNumber_idx" ON "Dossier"("carNumber");
