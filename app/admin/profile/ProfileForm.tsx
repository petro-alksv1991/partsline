"use client";
import Message from "@/components/common/message/Message";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { useState, useTransition } from "react";
import { runAdminAction } from "@/utils/admin/admin-action.client";
applyGoogleTranslateFix();

export default function ProfileForm({ handleAction, user }) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState(null);

  function submit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const result = await runAdminAction(() => handleAction(formData));
      if (!result) return;
      setMessage(result);
    });
  }
  return (
    <div className="mx-auto max-w-sm p-6">
      <h1 className="mb-2 text-center text-2xl font-semibold">Профіль</h1>

      {message && (
        <Message message={message?.message} severity={message?.status} />
      )}
      <form action={submit} className="space-y-4" autoComplete="off">
        <div className="space-y-1">
          <label htmlFor="profile-username" className="block text-sm">
            Логін
          </label>
          <input
            type="email"
            id="profile-username"
            name="profile-username"
            autoComplete="off"
            className="w-full rounded-md border px-3 py-2"
            required
            placeholder="E-mail"
            defaultValue={user?.email || ''}
          />
        </div>

        <div className="space-y-1">
          <label className="block text-sm">Новий пароль</label>
          <input
            name="profile-password"
            type="password"
            className="w-full rounded-md border px-3 py-2"
            required
          />
        </div>

        <div className="space-y-1">
          <label className="block text-sm">Підтвердження пароля</label>
          <input
            name="profile-confirm-password"
            type="password"
            className="w-full rounded-md border px-3 py-2"
            required
          />
        </div>
        <button
          type="submit"
          className="w-full rounded-md bg-black px-4 py-2 text-white flex justify-center"
        >
          {isPending && (
            <div className="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
          )}
          {!isPending && <span>Зберегти</span>}
        </button>
      </form>
    </div>
  );
}
