'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { AppointmentStepper } from '@/components/account/make-appointment/appointment-stepper';

export default function MakeAppointmentPage() {
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);


  const currentStep = useMemo(() => {
    if (!selectedServiceId) return 1;

  }, [selectedServiceId]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <Image
          src="/images/garage/AUTO_CLUB_FR_logo.png"
          alt="Auto Club FR"
          width={360}
          height={108}
          className="h-20 w-auto max-w-[min(100%,360px)] object-contain sm:h-28"
        />
        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-bold text-gray-900">Prendre rendez-vous</h2>
          <p className="text-sm leading-relaxed text-gray-700">
            Réservez un créneau pour l&apos;entretien ou la réparation de votre véhicule
          </p>
        </div>
      </div>

      <AppointmentStepper currentStep={currentStep} />

    </div>
  );
}
