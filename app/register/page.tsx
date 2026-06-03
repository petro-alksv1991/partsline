'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { registerSchema, type RegisterInput } from "@/validators/register.schema";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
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
          <label className="block text-sm font-medium">
            E-mail <span className="text-red-500">*</span>
          </label>
          <input
            className="w-full border rounded px-3 py-2"
            type="email"
            placeholder="email@example.com"
            value={email}
            autoComplete="email"
            onChange={(e) => setEmail(e.target.value)}
          />
          {fieldErrors.email && <p className="text-red-600 text-sm">{fieldErrors.email}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <input
            className="w-full border rounded px-3 py-2"
            type="text"
            placeholder="Prénom (optionnel)"
            value={firstName}
            autoComplete="given-name"
            onChange={(e) => setFirstName(e.target.value)}
          />
          <input
            className="w-full border rounded px-3 py-2"
            type="text"
            placeholder="Nom (optionnel)"
            value={lastName}
            autoComplete="family-name"
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label className="block text-sm font-medium">
            Numéro de téléphone <span className="text-red-500">*</span>
          </label>
          <input
            className="w-full border rounded px-3 py-2"
            type="tel"
            placeholder="+33 6 12 34 56 78"
            value={phone}
            autoComplete="off"
            onChange={(e) => setPhone(e.target.value)}
          />
          {fieldErrors.phone && <p className="text-red-600 text-sm">{fieldErrors.phone}</p>}
        </div>

        <div className="space-y-1">
          <label className="block text-sm font-medium">
            Mot de passe <span className="text-red-500">*</span>
          </label>
          <input
            className="w-full border rounded px-3 py-2"
            type="password"
            placeholder="Mot de passe"
            value={password}
            autoComplete="new-password"
            onChange={(e) => setPassword(e.target.value)}
          />
          {fieldErrors.password && <p className="text-red-600 text-sm">{fieldErrors.password}</p>}
        </div>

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
