'use client';

import { Button } from '@/components/ui/button';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
import { useState } from 'react';
applyGoogleTranslateFix();

export default function ForgotPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

 const send = async () => {
    await fetch("/api/reset-password-request", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    setSent(true);
  };

  return (
    <div className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Réinitialisation du mot de passe</h1>
      {sent && (
        <p>Si l’e-mail existe, nous avons envoyé un message 😇</p>
      )} 
      <div className="space-y-4">
        <input
          className="w-full border rounded px-3 py-2"
          type="email"
          placeholder="email@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Button className="w-full" onClick={send} size="lg" type="button">
          Envoyer
        </Button>
      </div>
    </div>
  );
}