
// app/admin/login/page.tsx

"use client";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { signIn } from "next-auth/react";
import { useState } from "react";

applyGoogleTranslateFix();

export default function AdminLoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPending, setPending] = useState(false);

  const handleLogin = async (e: any) => {
    e.preventDefault();
    setPending(true);
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    if (res?.ok) {
      window.location.href = "/admin";
    } else {
      if (res.status === 401) {
        setError('Невірний логін або пароль');
      } else {
        setError(res.error)
      }
    }
    setPending(false);
  };

  return (
    <div className="mx-auto max-w-sm p-6">
      <h1 className="mb-4 text-center text-2xl font-semibold">Вхід в адмінку</h1>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4" autoComplete="off">
        <div className="space-y-1">
          <label className="block text-sm">Логін</label>
          <input
            name="admin-email"
            className="w-full rounded-md border px-3 py-2"
            placeholder="admin"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
            }}
          />
        </div>

        <div className="space-y-1">
          <label className="block text-sm">Пароль</label>
          <input
            name="password"
            type="password"
            className="w-full rounded-md border px-3 py-2"
            placeholder="••••••••"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button
          type="submit"
          className="w-full rounded-md bg-black px-4 py-2 text-white flex justify-center"
        >
          {isPending && (
            <div className="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
          )}
          {!isPending && <span>Увійти</span>}
        </button>

      </form>
    </div>
  );
}
