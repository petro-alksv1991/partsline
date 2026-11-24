'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
import { loginSchema, type LoginInput } from '@/validators/login.schema';
applyGoogleTranslateFix();

export default function LoginPage() {
  const router = useRouter();
  const [fields, setFields] = useState<LoginInput>({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof LoginInput, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;
    setFields((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  function goToRegister() {
    router.push('/register');
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const result = loginSchema.safeParse(fields);
    if (!result.success) {
      const errors: Partial<Record<keyof LoginInput, string>> = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof LoginInput;
        if (!errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    const res = await signIn('credentials', { redirect: false, ...result.data });
    setLoading(false);

    if (res?.ok) {
      router.push('/account');
    } else if (res?.error === 'EmailNotVerified') {
      setError(
        'Veuillez confirmer votre adresse e-mail avant de vous connecter. Consultez votre boîte de réception.',
      );
    } else {
      setError('E-mail ou mot de passe incorrect');
    }
  }

  return (
    <div className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Connexion</h1>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">
            E-mail <span className="text-red-500">*</span>
          </label>
          <input
            className={`w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${fieldErrors.email ? 'border-red-500' : ''}`}
            type="email"
            name="email"
            placeholder="email@example.com"
            value={fields.email}
            onChange={handleChange}
          />
          {fieldErrors.email && <p className="text-red-500 text-xs mt-1">{fieldErrors.email}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">
            Mot de passe <span className="text-red-500">*</span>
          </label>
          <input
            className={`w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${fieldErrors.password ? 'border-red-500' : ''}`}
            type="password"
            name="password"
            placeholder="Mot de passe"
            value={fields.password}
            onChange={handleChange}
          />
          {fieldErrors.password && (
            <p className="text-red-500 text-xs mt-1">{fieldErrors.password}</p>
          )}
        </div>

        {error && <p className="text-red-500 text-sm">{error}</p>}

        <Button className="w-full" disabled={loading} size="lg" type="submit">
          {loading ? 'Connexion...' : 'Se connecter'}
        </Button>
      </form>

      <Button className="w-full mt-3" size="lg" onClick={goToRegister}>
        S'inscrire
      </Button>

      <p className="mt-3 text-sm">
        Mot de passe oublié ?{' '}
        <a href="/forgot" className="text-blue-600">
          Réinitialiser le mot de passe
        </a>
      </p>
    </div>
  );
}
