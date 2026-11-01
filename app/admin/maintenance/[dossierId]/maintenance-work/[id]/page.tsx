import { notFound } from "next/navigation"
import PageEditLayout from "@/components/common/layout/PageEditLayout"
import MaintenanceWorkForm from "@/components/maintenance/MaintenanceWorkForm"
import { getMaintenanceById } from "@/actions/admin/maintenance-work.action"
import { getMaintenanceCategories } from "@/actions/admin/maintenance-category.action"

interface Props {
  params: Promise<{ dossierId: string; id: string }>
}

export default async function MaintenanceWorkEditPage({ params }: Props) {
  const { dossierId, id } = await params
  const [maintenance, categories] = await Promise.all([
    getMaintenanceById(Number(id)),
    getMaintenanceCategories(),
  ])

  if (!maintenance || maintenance.dossierId !== Number(dossierId)) {
    notFound()
  }

  const dossierTitle = [maintenance.dossier.carBrand, maintenance.dossier.carNumber]
    .filter(Boolean)
    .join(" ")

  return (
    <PageEditLayout
      title={`Редагування ТО — ${dossierTitle}`}
      linkText="← До списку ТО"
      backLink="/admin/maintenance"
    >
      <MaintenanceWorkForm
        dossierId={maintenance.dossierId}
        maintenance={maintenance}
        categories={categories}
      />
    </PageEditLayout>
  )
}
