-- AlterTable : compteur de consultations par plaque (impact de l'économiseur VIS)
ALTER TABLE "VehicleLookupCache" ADD COLUMN "lookups" INTEGER NOT NULL DEFAULT 1;
