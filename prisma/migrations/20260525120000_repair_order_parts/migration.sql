-- CreateTable
CREATE TABLE "RepairOrderPart" (
    "id" SERIAL NOT NULL,
    "repairOrderId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,

    CONSTRAINT "RepairOrderPart_pkey" PRIMARY KEY ("id")
);

-- Migrate legacy parts (format "productId:title" or plain title)
INSERT INTO "RepairOrderPart" ("repairOrderId", "productId", "title")
SELECT
    ro."id",
    resolved."productId",
    resolved."title"
FROM "RepairOrder" ro
CROSS JOIN LATERAL unnest(COALESCE(ro."parts", ARRAY[]::TEXT[])) AS u("part")
CROSS JOIN LATERAL (
    SELECT
        CASE
            WHEN u."part" ~ '^[0-9]+:' THEN split_part(u."part", ':', 1)::INTEGER
            ELSE NULL
        END AS "parsedProductId",
        CASE
            WHEN u."part" ~ '^[0-9]+:' THEN substring(u."part" FROM position(':' IN u."part") + 1)
            ELSE u."part"
        END AS "title"
) AS parsed
CROSS JOIN LATERAL (
    SELECT
        COALESCE(parsed."parsedProductId", p."id") AS "productId",
        parsed."title"
    FROM "Product" p
    WHERE
        (parsed."parsedProductId" IS NOT NULL AND p."id" = parsed."parsedProductId")
        OR (
            parsed."parsedProductId" IS NULL
            AND lower(trim(p."title")) = lower(trim(parsed."title"))
        )
    LIMIT 1
) AS resolved
WHERE resolved."productId" IS NOT NULL;

-- DropColumn
ALTER TABLE "RepairOrder" DROP COLUMN "parts";

-- CreateIndex
CREATE INDEX "RepairOrderPart_repairOrderId_idx" ON "RepairOrderPart"("repairOrderId");

-- CreateIndex
CREATE INDEX "RepairOrderPart_productId_idx" ON "RepairOrderPart"("productId");

-- AddForeignKey
ALTER TABLE "RepairOrderPart" ADD CONSTRAINT "RepairOrderPart_repairOrderId_fkey" FOREIGN KEY ("repairOrderId") REFERENCES "RepairOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairOrderPart" ADD CONSTRAINT "RepairOrderPart_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
