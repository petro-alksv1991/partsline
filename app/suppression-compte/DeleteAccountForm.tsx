'use client';

import { useState } from 'react';
import { signOut, useSession } from 'next-auth/react';

export default function DeleteAccountForm() {
  const { data: session } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmed || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || 'Erreur. Veuillez réessayer.');
        return;
      }
      setDone(true);
      // Якщо видалено акаунт, під яким залогінені на сайті, закриваємо сесію.
      if (session?.user?.email && session.user.email.toLowerCase() === email.trim().toLowerCase()) {
        await signOut({ redirect: false });
      }
    } catch {
      setError('Erreur réseau. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl border border-green-300 bg-green-50 p-5 text-green-800">
        Votre compte a été supprimé. Merci d&apos;avoir utilisé PARTSLINE.
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
      <div>
        <label className="block text-sm mb-1" htmlFor="del-email">Adresse e-mail du compte</label>
        <input
          id="del-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border px-3 py-2"
        />
      </div>
      <div>
        <label className="block text-sm mb-1" htmlFor="del-password">Mot de passe</label>
        <input
          id="del-password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border px-3 py-2"
        />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>Je comprends que la suppression de mon compte est définitive et ne peut pas être annulée.</span>
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={!confirmed || loading}
        className="rounded-xl bg-red-600 px-4 py-2 text-white disabled:opacity-50"
      >
        {loading ? 'Suppression…' : 'Supprimer définitivement mon compte'}
      </button>
    </form>
  );
}
