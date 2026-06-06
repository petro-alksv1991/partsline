import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<{ plate?: string; key?: string }>;
};

export default async function PlateRedirectPage({ searchParams }: Props) {
  const params = await searchParams;
  const plate  = params.plate;
  const key    = params.key;

  const qs = new URLSearchParams({ type: "plate" });
  if (plate) qs.set("q", plate);
  if (key)   qs.set("key", key);

  redirect(`/search/results?${qs.toString()}`);
}
