"use client";

import Message from "@/components/common/message/Message";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { useState, useTransition } from "react";
import { runAdminAction } from "@/utils/admin/admin-action.client";

applyGoogleTranslateFix();

export default function DiscountForm({
  percent = 0,
  handleAction,
}: {
  percent: number;
  handleAction: any;
}) {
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
    <div>
      {message && (
        <Message message={message?.message} severity={message?.status} />
      )}
      <form action={submit} className="space-y-4" autoComplete="off">
        <div className="space-y-1">
          <input
            type="number"
            id="discount"
            name="discount"
            required
            className="w-full rounded-md border px-3 py-2"
            placeholder="Знижка"
            defaultValue={percent}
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
