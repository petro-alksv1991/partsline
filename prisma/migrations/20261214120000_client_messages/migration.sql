-- CreateTable
CREATE TABLE "ClientMessage" (
    "id" SERIAL NOT NULL,
    "phoneKey" TEXT NOT NULL,
    "scheduleId" INTEGER,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClientMessage_dedupeKey_key" ON "ClientMessage"("dedupeKey");

-- CreateIndex
CREATE INDEX "ClientMessage_phoneKey_createdAt_idx" ON "ClientMessage"("phoneKey", "createdAt");
