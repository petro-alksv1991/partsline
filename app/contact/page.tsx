"use client";
import { useEffect, useState } from "react";
import * as z from "zod";
import { ContactInfo } from "@prisma/client";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import BreadCrumbs from "@/components/common/BreadCrumbs";
applyGoogleTranslateFix();

const schema = z.object({
  name: z.string({ message: "Champ obligatoire" }),
  email: z
    .string()
    .email({
      message: "S'il vous plaît, mettez une adresse email valide.",
    })
    .optional(),
  phone: z.string({ message: "Champ obligatoire" }).trim(),
  message: z.string({ message: "Champ obligatoire" }),
});

export default function ContactPage() {
  const [pending, setPending] = useState(false);
  const [contact, setContact] = useState<ContactInfo>();
  const [ok, setOk] = useState<null | boolean>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/contact", {
          method: "GET",
          headers: {
            "Cache-Control": "no-store",
          },
        });
        if (!res.ok) return;
        const data = await res.json();
        setContact({
          phone: data?.phone ?? "",
          email: data?.email ?? "",
        } as ContactInfo);
      } catch { }
    })();
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setPending(true);
    setOk(null);
    setError(null);

    const currentTarget = e.currentTarget;
    const form = new FormData(currentTarget);
    const data = {
      name: form.get("contact-name"),
      email: form.get("contact-email") || undefined,
      phone: form.get("contact-phone"),
      message: form.get("message"),
    };

    const validate = schema.safeParse(data);
    if (!validate.success) {
      setOk(false);
      setPending(false);
      setError(validate?.error?.issues[0]?.message);
    }

    if (validate.success) {
      try {
        const res = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });

        if (!res.ok) {
          const message = await res?.json().catch(() => null);
          setOk(false);
          throw new Error(message?.message || res.statusText);
        }

        setOk(true);
        currentTarget.reset();
      } catch (err: any) {
        setOk(false);
        setError(err?.message || "Erreur réseau");
      } finally {
        setPending(false);
      }
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">

      <BreadCrumbs>
        / <span>Contact</span>
      </BreadCrumbs>
      <h1 className="text-3xl font-bold mb-4 mt-4">Contact</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Блок контактів зліва */}
        <div className="md:col-span-1 rounded-xl border bg-white p-5 shadow-sm">
          <ul className="space-y-3 text-sm">
            <li className="font-medium">
              PARTSLINE
              <br />
              17 bis Rue Gay Lussac, 95500 Gonesse
            </li>
            <li className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-green-500" />
              <span>Lun – Ven : 8h – 20h</span>
            </li>
            <li className="font-medium">Téléphone : {contact?.phone}</li>
            <li className="font-medium break-all">Email : {contact?.email}</li>
          </ul>
        </div>

        {/* Форма справа */}
        <div className="md:col-span-2 rounded-xl border bg-white p-5 shadow-sm">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm mb-1">Votre nоm*</label>
                <input
                  name="contact-name"
                  required
                  className="w-full rounded-md border px-3 py-2 outline-none focus:border-blue-500"
                  //placeholder="Votre nom"
                  autoComplete="off"
                />
              </div>
              <div>
                <label className="block text-sm mb-1">
                  Votre adresse(еmail)
                </label>
                <input
                  type="email"
                  name="contact-email"
                  className="w-full rounded-md border px-3 py-2 outline-none focus:border-blue-500"
                  placeholder="Email"
                  autoComplete="off"
                />
              </div>
              <div>
                <label className="block text-sm mb-1">Contacts (tél.)</label>
                <input
                  name="contact-phone"
                  required
                  className="w-full rounded-md border px-3 py-2 outline-none focus:border-blue-500"
                  placeholder="+380 XX XXX XX XX"
                  autoComplete="off"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm mb-1">Votre message *</label>
              <textarea
                name="message"
                required
                rows={5}
                className="w-full rounded-md border px-3 py-2 outline-none focus:border-blue-500"
                placeholder="Écrivez votre message…"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={pending}
                className="rounded-md bg-blue-600 px-5 py-2.5 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {pending ? "Envoi…" : "ENVOYER"}
              </button>

              {ok === true && (
                <span className="text-green-600 text-sm">Message envoyé ✔</span>
              )}
              {ok === false && (
                <span className="text-red-600 text-sm">
                  {error || "Erreur"}
                </span>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
