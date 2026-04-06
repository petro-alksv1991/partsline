import { NextResponse } from "next/server";
import { Feedback } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import logger from "@/lib/logger";

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/feedback' });
  try {
    const body: Feedback = await req.json();
    log.info({ params: { name: body?.name, phone: body?.phone } }, 'Submit feedback');

    if (!body?.name) {
      log.error({ error: 'Missing name' }, 'Validation failed');
      return NextResponse.json(
        { status: "ERROR", message: "Le champ nom est obligatoire." },
        { status: 400 }
      );
    }

    if (!body?.phone) {
      log.error({ error: 'Missing phone' }, 'Validation failed');
      return NextResponse.json(
        { status: "ERROR", message: "Le champ téléphone est obligatoire." },
        { status: 400 }
      );
    }

    if (!body?.message) {
      log.error({ error: 'Missing message' }, 'Validation failed');
      return NextResponse.json(
        { status: "ERROR", message: "Le champ message est obligatoire" },
        { status: 400 }
      );
    }

    const created = await prisma.feedback.create({ data: body });

    log.info({ result: { feedbackId: created.id } }, 'Feedback submitted');
    return NextResponse.json(
      { status: "SUCCESS", message: "Succès" },
      { status: 201 }
    );
  } catch (e: any) {
    log.error({ error: e?.message ?? 'Unknown error' }, 'Submit feedback failed');
    return NextResponse.json(
      { status: "ERROR", message: e?.message ?? "Échec de l'envoi du message" },
      { status: 400 }
    );
  }
}
