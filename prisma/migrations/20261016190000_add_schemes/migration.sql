-- CreateTable
CREATE TABLE "Scheme" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Scheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchemeMarker" (
    "id" SERIAL NOT NULL,
    "schemeId" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "labelX" DOUBLE PRECISION NOT NULL,
    "labelY" DOUBLE PRECISION NOT NULL,
    "pointX" DOUBLE PRECISION NOT NULL,
    "pointY" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "SchemeMarker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchemeMarkerCrossCode" (
    "markerId" INTEGER NOT NULL,
    "crossCodeId" INTEGER NOT NULL,

    CONSTRAINT "SchemeMarkerCrossCode_pkey" PRIMARY KEY ("markerId","crossCodeId")
);

-- CreateIndex
CREATE INDEX "SchemeMarker_schemeId_idx" ON "SchemeMarker"("schemeId");

-- CreateIndex
CREATE INDEX "SchemeMarkerCrossCode_crossCodeId_idx" ON "SchemeMarkerCrossCode"("crossCodeId");

-- AddForeignKey
ALTER TABLE "SchemeMarker" ADD CONSTRAINT "SchemeMarker_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchemeMarkerCrossCode" ADD CONSTRAINT "SchemeMarkerCrossCode_markerId_fkey" FOREIGN KEY ("markerId") REFERENCES "SchemeMarker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchemeMarkerCrossCode" ADD CONSTRAINT "SchemeMarkerCrossCode_crossCodeId_fkey" FOREIGN KEY ("crossCodeId") REFERENCES "ProductCrossCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
