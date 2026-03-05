import { NextResponse } from "next/server";
import { Feedback } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const body: Feedback = await req.json();

    if (!body?.name) {
      return NextResponse.json(
        {
          status: "ERROR",
          message: "Le champ nom est obligatoire.",
        },
        { status: 400 }
      );
    }

    if (!body?.phone) {
      return NextResponse.json(
        {
          status: "ERROR",
          message: "Le champ téléphone est obligatoire.",
        },
        { status: 400 }
      );
    }

    if (!body?.message) {
      return NextResponse.json(
        {
          status: "ERROR",
          message: "Le champ message est obligatoire",
        },
        { status: 400 }
      );
    }

    const created = await prisma.feedback.create({
      data: body,
    });

    return NextResponse.json(
      {
        status: "SUCCESS",
        message: "Succès",
      },
      {
        status: 201,
      }
    );
  } catch (e) {
    return NextResponse.json(
      {
        status: "ERROR",
        message: e?.message ?? "Échec de l'envoi du message",
      },
      { status: 400 }
    );
  }
}

