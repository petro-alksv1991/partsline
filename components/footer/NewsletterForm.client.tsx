'use client';

import React, { useState } from 'react';

export default function NewsletterForm() {
  const [pending, setPending] = useState(false);
  const [ok, setOk] = useState<null | boolean>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setOk(null);
    setError(null);

    const form = e.currentTarget;
    const name = (form.elements.namedItem('name') as HTMLInputElement)?.value.trim();
    const email = (form.elements.namedItem('email') as HTMLInputElement)?.value.trim();

    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email }),
      });

      if (res.ok) {
        setOk(true);
        form.reset();
      } else {
        setOk(false);
        setError("Une erreur s'est produite.");
      }
    } catch {
      setOk(false);
      setError("Une erreur s'est produite.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input
          type="text"
          name="name"
          placeholder="Nom Prénom"
          required
          className="w-full rounded-md border px-3 py-2"
        />
        <input
          type="email"
          name="email"
          placeholder="Votre Adresse E-mail"
          required
          className="w-full rounded-md border px-3 py-2"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
      >
        VALIDER
      </button>

      {ok === true && <p className="text-green-600 mt-1">C’est fait.</p>}
      {ok === false && error && <p className="text-red-600 mt-1">{error}</p>}
    </form>
  );
}