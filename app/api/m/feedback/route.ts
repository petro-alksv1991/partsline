import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { fail, ok, readJson } from '@/lib/mobile/http';

export const runtime = 'nodejs';

const schema = z.object({
  name: z.string().trim().min(1, 'Le champ nom est obligatoire.').max(200),
  email: z.union([z.literal(''), z.string().trim().email("S'il vous plaît, mettez une adresse email valide.")]).optional(),
  phone: z.string().trim().min(1, 'Le champ téléphone est obligatoire.').max(50),
  message: z.string().trim().min(1, 'Le champ message est obligatoire').max(5000),
});

/** Форма «Contact»: запис у Feedback, як /api/feedback. */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse((await readJson(req)) ?? {});
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Données invalides');
  try {
    const { name, email, phone, message } = parsed.data;
    await prisma.feedback.create({ data: { name, email: email || null, phone, message } });
    return ok({ message: 'Message envoyé ✔' }, { status: 201 });
  } catch {
    return fail("Échec de l'envoi du message", 500);
  }
}
