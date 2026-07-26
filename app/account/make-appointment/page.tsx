'use client';
import Image from 'next/image';

export default function MakeAppointmentPage() {
  return (
    <div className="space-y-3">
      <div className="text-center space-y-4 mb-2">
        <div className="flex justify-center">
          <Image
            src="/images/garage/AUTO_CLUB_FR_logo.png"
            alt="Auto Club FR"
            width={360}
            height={108}
            className="h-20 sm:h-28 w-auto max-w-[min(100%,360px)] object-contain"
          />
        </div>
        <div className="space-y-3 text-sm leading-relaxed">
          <h2 className="text-xl font-bold text-gray-900">Prendre rendez-vous</h2>
          <p className="text-gray-700">
            Réservez un créneau pour l'entretien ou la réparation de votre véhicule
          </p>
        </div>
      </div>
    </div>
  );
}
