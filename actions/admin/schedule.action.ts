"use server";
import { prisma } from "@/lib/prisma";
import { Schedule } from "@prisma/client";


export async function getSchedules(): Promise<Schedule[]> {
  return await prisma.schedule.findMany();
}
