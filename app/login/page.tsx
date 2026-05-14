'use client';

import React, { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
applyGoogleTranslateFix();

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await signIn('credentials', { redirect: false, email, password });

    setLoading(false);
    if (res?.ok) {
      try {
        const raw = localStorage.getItem('cart') || '[]';
        const items = JSON.parse(raw);
        if (Array.isArray(items) && items.length) {
          await fetch('/api/cart/attach', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items }),
          });
        }
        localStorage.removeItem('cart');
      } catch {}
      router.push('/account');
    } else {
      setError('E-mail ou mot de passe incorrect');
    }
  }

  return (
    <div className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Connexion</h1>

      <form onSubmit={onSubmit} className="space-y-4">
        <input
          className="w-full border rounded px-3 py-2"
          type="email"
          placeholder="email@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="w-full border rounded px-3 py-2"
          type="password"
          placeholder="Mot de passe"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <p className="text-red-600">{error}</p>}
        <button className="w-full border rounded px-3 py-2" disabled={loading} type="submit">
          {loading ? 'Connexion...' : 'Se connecter'}
        </button>
      </form>

      <p className="mt-3 text-sm">
        Mot de passe oublié ? <a href="/forgot" className="text-blue-600">Réinitialiser le mot de passe</a>
      </p>

      <p className="mt-4 text-sm">
        Vous n’avez pas de compte? <a className="text-blue-600" href="/register">S'inscrire</a>
      </p>
    </div>
  );
}