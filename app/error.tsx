"use client";

import { applyGoogleTranslateFix } from "@/utils/apply-google-translate";

export default function Error({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {

  applyGoogleTranslateFix();
  return (
    <div className="bg-white text-gray-900 flex  flex-col h-full justify-center items-center">
      <h2>Une erreur s’est produite</h2>
      <p className="text-red-500">{error.message}</p>
      <button
        className="rounded-xl px-4 py-2 bg-black text-white mt-6"
        onClick={() => reset()}
      >
        Réessayer
      </button>
    </div>
  );
}
