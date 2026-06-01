import type { Dossier, DossierMaintenance, DossierWork } from "@prisma/client"

export type DossiersData = {
  dossiers: DossierWithMaintenances[]
  total: number
  totalPages: number
  pageSize: number
}

export type DossierMaintenanceWithWorks = DossierMaintenance & {
  works: DossierWork[]
}

export type DossierWithMaintenances = Dossier & {
  maintenances: DossierMaintenanceWithWorks[]
}
