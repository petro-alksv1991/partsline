import { redirect } from "next/navigation";
import { Suspense } from "react";

export default async function VerifyPage(props) {
  const searchParams = await props.searchParams;
  const token = searchParams.token;

  if (!token) {
    return (
      <Suspense fallback={<Loading />}>
        <NotVerify />
      </Suspense>
    );
  }

  const res = await fetch(
    `${process.env.NEXTAUTH_URL}/api/verify-email?token=${token}`,
    { method: "GET", cache: "no-store" }
  );

  const data = await res.json();
  if (data.status === "SUCCESS") {
    redirect("/login");
  }

  return (
    <Suspense fallback={<Loading />}>
      <Verify data={data} />
    </Suspense>
  );
}

function Verify({ data }) {
  return (
    <section className="max-w-7xl mx-auto px-4 py-8">
      {data.status === "SUCCESS" && (
        <p className="text-gray-600 mt-1">
          Vous avez confirmé votre e-mail, vous pouvez accéder à votre compte.
        </p>
      )}

      {(!data?.status || data.status === 'ERROR' ) && data.message && (
        <p className="text-gray-600 mt-1">{data.message}</p>
      )}
    </section>
  );
}

function NotVerify() {
  return (
    <section className="max-w-7xl mx-auto px-4 py-8">
      <p className="text-gray-600 mt-1">
        Un e-mail de confirmation d’inscription a été envoyé à votre adresse
        électronique.
      </p>
    </section>
  );
}

function Loading() {
  return (
    <div className="flex justify-center h-full items-center">
      <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
    </div>
  );
}
