'use client';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
import { useSession } from 'next-auth/react';
applyGoogleTranslateFix();

export default function SignedInAs() {
  const { data } = useSession();
  return (
    <div className="text-sm text-gray-600">
      Connecté en tant que : <span className="font-medium">{data?.user?.email ?? '—'}</span>
    </div>
  );
}