import { NextResponse } from 'next/server';
import { cookies } from "next/headers";

export async function POST() {
  const store = cookies();
  const all = store.getAll();

  all.forEach(c => {
    if (c.name.startsWith("next-auth")) {
      store.set(c.name, "", { expires: new Date(0) });
    }
  });

  return NextResponse.json({ success: true });
}