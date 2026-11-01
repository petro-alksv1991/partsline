import { notFound } from "next/navigation"
import PageEditLayout from "@/components/common/layout/PageEditLayout"
import MaintenanceWorkForm from "@/components/maintenance/MaintenanceWorkForm"
import { getDossierById } from "@/actions/admin/dossier.action"
import { getMaintenanceCategories } from "@/actions/admin/maintenance-category.action"

interface Props {
  params: Promise<{ dossierId: string }>
}

export default async function MaintenanceWorkNewPage({ params }: Props) {
  const { dossierId } = await params
  const id = Number(dossierId)
  const [dossier, categories] = await Promise.all([
    getDossierById(id),
    getMaintenanceCategories(),
  ])

  if (!dossier) {
    notFound()
  }

  const dossierTitle = [dossier.carBrand, dossier.carNumber]
    .filter(Boolean)
    .join(" ")

  return (
    <PageEditLayout
      title={`Нове ТО — ${dossierTitle}`}
      linkText="← До списку ТО"
      backLink="/admin/maintenance"
    >
      <MaintenanceWorkForm dossierId={id} categories={categories} />
    </PageEditLayout>
  )
}
