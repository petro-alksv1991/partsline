'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { registerSchema, type RegisterInput } from "@/validators/register.schema";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Button } from '@/components/ui/button';
import { PhoneInput } from "@/components/ui/phone-input";
applyGoogleTranslateFix();

type FieldErrors = Partial<Record<keyof RegisterInput, string>>;

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = registerSchema.safeParse({ email, password, phone });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors;
        if (!errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: parsed.data.email,
          password: parsed.data.password,
          phone: parsed.data.phone,
          ...(firstName ? { firstName } : {}),
          ...(lastName ? { lastName } : {}),
        }),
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
      <form onSubmit={onSubmit} className="space-y-4" noValidate>

        <div className="space-y-1">
          <label className="block text-sm font-medium mb-1">
            E-mail <span className="text-red-500">*</span>
          </label>
          <input
            className={`w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${fieldErrors.email ? 'border-red-500' : ''}`}
            type="email"
            placeholder="email@example.com"
            value={email}
            autoComplete="email"
            onChange={(e) => setEmail(e.target.value)}
          />
          {fieldErrors.email && <p className="text-red-500 text-xs mt-1">{fieldErrors.email}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <input
            className="w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
            type="text"
            placeholder="Prénom (optionnel)"
            value={firstName}
            autoComplete="given-name"
            onChange={(e) => setFirstName(e.target.value)}
          />
          <input
            className="w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
            type="text"
            placeholder="Nom (optionnel)"
            value={lastName}
            autoComplete="family-name"
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label className="block text-sm font-medium mb-1">
            Numéro de téléphone <span className="text-red-500">*</span>
          </label>
          <PhoneInput
            placeholder="xxxxxxxxx"
            value={phone}
            autoComplete="off"
            onChange={(v) => setPhone(v)}
          />
          {fieldErrors.phone && <p className="text-red-500 text-xs mt-1">{fieldErrors.phone}</p>}
        </div>

        <div className="space-y-1">
          <label className="block text-sm font-medium mb-1">
            Mot de passe <span className="text-red-500">*</span>
          </label>
          <input
            className={`w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${fieldErrors.password ? 'border-red-500' : ''}`}
            type="password"
            placeholder="Mot de passe"
            value={password}
            autoComplete="new-password"
            onChange={(e) => setPassword(e.target.value)}
          />
          {fieldErrors.password && <p className="text-red-500 text-xs mt-1">{fieldErrors.password}</p>}
        </div>

        {error && <p className="text-red-500 text-sm">{error}</p>}

        <Button className="w-full" disabled={loading} size="lg" type="submit">
          {loading ? "Inscription…" : "S'inscrire"}
        </Button>
      </form>
      <p className="mt-4 text-sm">
        Vous avez déjà un compte? <a className="text-blue-600" href="/login">Se connecter</a>
      </p>
    </div>
  );
}
