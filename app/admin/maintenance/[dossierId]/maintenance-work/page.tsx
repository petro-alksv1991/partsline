import { notFound } from "next/navigation"
import PageEditLayout from "@/components/common/layout/PageEditLayout"
import MaintenanceWorkForm from "@/components/maintenance/MaintenanceWorkForm"
import { getDossierById } from "@/actions/admin/dossier.action"

interface Props {
  params: Promise<{ dossierId: string }>
}

export default async function MaintenanceWorkNewPage({ params }: Props) {
  const { dossierId } = await params
  const id = Number(dossierId)
  const dossier = await getDossierById(id)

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
      <MaintenanceWorkForm dossierId={id} />
    </PageEditLayout>
  )
}
