"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";

applyGoogleTranslateFix();

export default function AccountPage() {
  const { data, status } = useSession();

  if (status === "loading")
    return (
      <div className="container mx-auto p-6 flex h-full justify-center items-center">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );

  return (
    <div className="container mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="text-sm text-gray-600">
          Connecté en tant que :{" "}
          <span className="font-medium">{data?.user?.email ?? "—"}</span>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6">
        <aside className="col-span-12 md:col-span-3 space-y-6">
          <nav>
            <h3 className="text-sm font-semibold mb-2">
              Commandes et services
            </h3>
            <ul className="space-y-2">
              <li>
                <Link className="text-blue-600" href="/account/orders">
                  Commandes
                </Link>
              </li>
            </ul>
          </nav>

          <nav>
            <h3 className="text-sm font-semibold mb-2">Mes informations</h3>
            <ul className="space-y-2">
              <li>
                <Link className="text-blue-600" href="/account/address">
                  Adresse
                </Link>
              </li>
              <li>
                <Link className="text-blue-600" href="/account/vehicles">
                  Mes informations
                </Link>
              </li>
              <li>
                <Link className="text-blue-600" href="/account/password">
                  Changer le mot de passe
                </Link>
              </li>
            </ul>
          </nav>
        </aside>

        <main className="col-span-12 md:col-span-9 space-y-3">
          <h1 className="text-2xl font-bold">Mon compte</h1>
          <div>Email: {data?.user?.email ?? "—"}</div>
          <div className="flex gap-3">
            <button
              className="btn btn-danger"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              Se déconnecter
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
