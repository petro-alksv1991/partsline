"use client";

import Message from "@/components/common/message/Message";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { useState, useTransition } from "react";

applyGoogleTranslateFix();

export default function ChangePasswordForm({ handleAction }) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState(null);

 function onSubmit(formData: FormData) {
    setMessage(null)
    startTransition(async () => {
      const result = await handleAction(formData)
        setMessage(result)
    })
  }
  return (
    <div className="max-w-lg mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Feroarje wachtwurd</h1>
      <a href="/account" className="btn btn-neutral mb-4">
        ← Retour
      </a>

        {message && (
          <Message message={message?.message} severity={message?.status} />
        
      )}

      <form action={onSubmit} className="space-y-4">
        <div>
          <label className="block text-sm mb-1">Nouveau mot de passe</label>
          <input
            type="password"
            name="account-new-password"
            className="w-full border rounded px-3 py-2"
          
          />
        </div>
        <div>
          <label className="block text-sm mb-1">Confirmez le mot de passe</label>
          <input
            type="password"
            name="account-confirm-new-password"
            className="w-full border rounded px-3 py-2"
           
          />
        </div>

        <button type="submit" className="btn btn-primary min-w-[8rem] justify-center">
          {isPending && 
             <div className="w-5 h-5 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
          }
          {!isPending && 
            <span>Rêde</span>
          }
        </button>
      </form>
    </div>
  );
}
