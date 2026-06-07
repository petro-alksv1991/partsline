"use client";

import Message from "@/components/common/message/Message";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Role, User } from "@prisma/client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Status } from "@/utils/common/status-action.utils";
import { runAdminAction } from "@/utils/admin/admin-action.client";
applyGoogleTranslateFix();

export default function UserForm({
  user = null,
  password = null,
  handleAction,
}: {
  user?: User;
  handleAction: any;
  password?: string;
}) {
  const [message, setMessage] = useState(null);
  const [isPending, startTransition] = useTransition();
  const [passwordVisible, setVisible] = useState(!!user);
  const router = useRouter();

  function submit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const result = await runAdminAction(() => handleAction(formData));
      if (!result) return;

      if (result?.status === Status.SUCCESS) {
        router.push("/admin/users");
        return;
      }

      setMessage(result);
    });
  }

  return (
    <div className="rounded-md border bg-white p-4">
      {message && (
        <Message message={message?.message} severity={message?.status} />
      )}

      <form className="grid gap-4 md:grid-cols-2" action={submit}>
        <div>
          <label htmlFor="userLastName" className="mb-1 block text-sm">Фамілія*</label>
          <input
            id="userLastName"
            name="userLastName"
            autoComplete="off" 
            required
            className="w-full rounded border px-3 py-2"
            defaultValue={user?.lastName ?? ""}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm">Імя*</label>
          <input
            name="userFirstName"
            required
            className="w-full rounded border px-3 py-2"
            defaultValue={user?.firstName ?? ""}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm">Контакти</label>
          <input
            type="tel"
            autoComplete="off"
            name="userPhone"
            className="w-full rounded border px-3 py-2" 
            defaultValue={user?.phone ?? ""}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm">Пошта *</label>
          <input
            type="email"
            required
            name="userEmail"
            className="w-full rounded border px-3 py-2"
            defaultValue={user?.email ?? ""}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm">Роль</label>
          <select
            name="userRole"
            className="w-full rounded border px-3 py-2"
            defaultValue={user?.role ?? Role.USER}
          >
            <option value={Role.ADMIN}>Адмін</option>
            <option value={Role.USER}>Користувач</option>
            <option value={Role.USER_PRO}>Користувач Pro</option>
          </select>
        </div>
        {!passwordVisible && (
          <div>
            <label className="mb-1 block text-sm">Пароль *</label>
            <input
              type="text"
              required
              name="userPassword"
              className="w-full rounded border px-3 py-2"
              defaultValue={password}
            />
          </div>
        )}

        {passwordVisible && (
          <div className="flex items-center mt-4">
            <div
              className="text-blue-600 hover:underline cursor-pointer"
              onClick={() => setVisible(false)}
            >
              Змінити пароль
            </div>
          </div>
        )}
        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full rounded-md bg-black px-4 py-2 text-white flex justify-center"
          >
            {isPending && (
              <div className="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
            )}
            {!isPending && <span>Зберегти</span>}
          </button>
        </div>
      </form>
    </div>
  );
}
