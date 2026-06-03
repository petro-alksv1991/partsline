"use client";

import Message from "@/components/common/message/Message";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { useState, useTransition } from "react";

applyGoogleTranslateFix();

export default function ChangePasswordForm({ handleAction }) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState(null);

  function onSubmit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const result = await handleAction(formData);
      setMessage(result);
    });
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 max-w-lg">
      <h2 className="text-xl font-semibold text-gray-900 mb-5">
        Changer le mot de passe
      </h2>

      {message && (
        <div className="mb-4">
          <Message message={message?.message} severity={message?.status} />
        </div>
      )}

      <form action={onSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Nouveau mot de passe
          </label>
          <input
            type="password"
            name="account-new-password"
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Confirmer le mot de passe
          </label>
          <input
            type="password"
            name="account-confirm-new-password"
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <button
          type="submit"
          className="btn btn-primary min-w-32 justify-center"
        >
          {isPending ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <span>Enregistrer</span>
          )}
        </button>
      </form>
    </div>
  );
}
