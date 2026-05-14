'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
applyGoogleTranslateFix();

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [name, setName] = useState(""); // опційно: якщо у схемі ще є name
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = { email, password };
      if (name) payload.name = name;
      if (firstName) payload.firstName = firstName;
      if (lastName) payload.lastName = lastName;

      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error((data && (data as any).error) || "Erreur d'inscription");
      }
    
      router.push("/verify");
    } catch (err: any) {
      setError(err?.message || "Server error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Inscription</h1>
      <form onSubmit={onSubmit} className="space-y-4">
        <input
          className="w-full border rounded px-3 py-2"
          type="email"
          placeholder="email@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        {/* Опційні поля імені — заповнюй, якщо є у схемі */}
        <div className="grid grid-cols-2 gap-3">
          <input
            className="w-full border rounded px-3 py-2"
            type="text"
            placeholder="Prénom (optionnel)"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
          />
          <input
            className="w-full border rounded px-3 py-2"
            type="text"
            placeholder="Nom (optionnel)"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>

        {/* Легасі-поле name, якщо залишилось у схемі */}
        <input
          className="w-full border rounded px-3 py-2"
          type="text"
          placeholder="Nom complet (optionnel)"
          value={name}
          onChange={(e) => setName(e.target.value)}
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
          {loading ? "Inscription…" : "S'inscrire"}
        </button>
      </form>
      <p className="mt-4 text-sm">
        Vous avez déjà un compte? <a className="text-blue-600" href="/login">Se connecter</a>
      </p>
    </div>
  );
}