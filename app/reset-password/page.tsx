'use client';

import { useRouter } from 'next/navigation';
import { useState, Suspense, use } from 'react';
import Loading from '../loading';
import { Button } from '@/components/ui/button';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
applyGoogleTranslateFix();

export default function ResetPasswordPage(props: { searchParams: Promise<{ token?: string }> }) {
  const searchParams = use(props.searchParams);
  return (
    <Suspense fallback={<Loading />}>
      <ResetPasswordInnerPage token={searchParams.token} />
    </Suspense>
    
  )
}


function ResetPasswordInnerPage({token}) {
  const router = useRouter();

  const [pwd, setPwd] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErr(null);
    setOk(false);
    try {
      const res = await fetch('/api/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password: pwd }),
      });
      const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Échec de la réinitialisation du mot de passe');
    if (data.status === "SUCCESS") {
       setOk(true);
        setTimeout(() => router.push('/login'), 800);
    } else {
      setErr(data.message);
    }

    } catch (e: any) {
      setErr(e?.message || 'Server error');
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return <div className="max-w-md mx-auto p-6">Impossible de réinitialiser le mot de passe</div>;
  }

  return (
    <div className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Nouveau mot de passe</h1>
      <form onSubmit={onSubmit} className="space-y-4">
        <input
          className="w-full border rounded px-3 py-2"
          type="password"
          placeholder="
          "
          value={pwd}
          onChange={(e) => setPwd(e.target.value)}
          required
        />
        {err && <p className="text-red-600">{err}</p>}
        {ok && <p className="text-green-700">Mot de passe mis à jour. Redirection vers la page de connexion…</p>}
        <Button className="w-full" disabled={loading} size="lg" type="submit">
          {loading ? 'Mise à jour...' : 'Changer le mot de passe'}
        </Button>
      </form>
    </div>
  );
}