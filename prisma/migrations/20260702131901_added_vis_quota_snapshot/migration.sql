-- CreateTable
CREATE TABLE IF NOT EXISTS "VisQuotaSnapshot" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "remaining" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisQuotaSnapshot_pkey" PRIMARY KEY ("id")
);
