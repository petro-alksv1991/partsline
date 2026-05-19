"use server";
import { prisma } from "@/lib/prisma";
import { Schedule } from "@prisma/client";
import { StatusAction } from "@/utils/common/status-action.utils";
import { z } from 'zod'

const eventSchema = z.object({
  carNumber: z.string().min(1, 'Введіть номер машини'),
  name: z.string().min(1, "Введіть ім'я клієнта"),
  phone: z
      .string()
      .min(1, 'Введіть номер телефону')
      .regex(
          /^\+?[0-9\s\-().]{7,20}$/,
          'Невірний формат номера телефону'
      ),
  time: z.string().min(1, 'Введіть час'),
  description: z.string(),
})

export async function getSchedules(): Promise<Schedule[]> {
  return await prisma.schedule.findMany();
}

export async function createSchedule(data: Omit<Schedule, "id">) {
  const parsed = eventSchema.safeParse(data);
  
  if (!parsed.success) {
    const message = parsed.error.issues.map((e) => e.message).join(", ");
    return StatusAction.error(message);
  }

  const schedule = await prisma.schedule.create({
    data: {
      carNumber: data.carNumber,
      name: data.name,
      phone: data.phone,
      time: data.time,
      description: data.description,
      startDate: data.startDate,
      endDate: data.endDate,
    },
  });
  return StatusAction.success("Запис створено", schedule);
}

export async function updateSchedule(id: number, data: Omit<Schedule, "id">) {
  const parsed = eventSchema.safeParse(data);
  if (!parsed.success) {
    const message = parsed.error.issues.map((e) => e.message).join(", ");
    return StatusAction.error(message);
  }

  const schedule = await prisma.schedule.update({
    where: { id },
    data: {
      carNumber: data.carNumber,
      name: data.name,
      phone: data.phone,
      time: data.time,
      description: data.description,
    },
  });
  return StatusAction.success("Запис оновлено", schedule);
}

export async function deleteSchedule(id: number): Promise<void> {
  await prisma.schedule.delete({ where: { id } });
}
