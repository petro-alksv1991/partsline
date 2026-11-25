import type { Metadata } from 'next';
import Image from 'next/image';
import { getBookedSchedules, getServiceTypes } from '@/actions/appointment.action';
import { GuestAppointmentForm } from '@/components/appointment/guest-appointment-form';
import BreadCrumbs from '@/components/common/BreadCrumbs';
import { Toaster } from '@/components/ui/sonner';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Prendre rendez-vous | PARTSLINE',
  description:
    "Réservez en ligne un créneau pour l'entretien ou la réparation de votre véhicule dans notre atelier.",
};

export default async function PrendreRendezVousPage() {
  const [serviceTypes, bookedSchedules] = await Promise.all([
    getServiceTypes(),
    getBookedSchedules(),
  ]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Toaster richColors position="top-right" closeButton />
      <div className="mx-auto max-w-4xl px-4 py-6 md:py-10">
        <BreadCrumbs>
          / <span>Prendre rendez-vous</span>
        </BreadCrumbs>

        <div className="mt-4 flex flex-col gap-4 sm:gap-6">
          <div className="flex flex-col items-center gap-3 text-center sm:gap-4">
            <div className="flex flex-col gap-1 sm:gap-2">
              <h1 className="text-lg font-bold text-gray-900 sm:text-xl">Prendre rendez-vous</h1>
              <p className="px-1 text-sm leading-relaxed text-gray-700">
                Réservez un créneau pour l&apos;entretien ou la réparation de votre véhicule
              </p>
            </div>
          </div>

          <GuestAppointmentForm serviceTypes={serviceTypes} bookedSchedules={bookedSchedules} />
        </div>
      </div>
    </div>
  );
}
