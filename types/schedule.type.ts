import type { ScheduleSource, ScheduleStatus } from '@prisma/client';

export type EventFormData = {
    date: Date;
    time: string;
    name: string;
    carNumber: string;
    customer_phone: string;
    description: string;
}

export type CalendarEventData = Pick<
    EventFormData,
    'name' | 'carNumber' | 'customer_phone' | 'description'
> & {
  status: ScheduleStatus | null;
  source: ScheduleSource;
  serviceTypeIds: number[];
  serviceTypeName: string | null;
  serviceTypeNames: string[];
}

export type CalendarEvent = {
  id: number
  title: string
  start: Date
  end: Date
  color?: string
  data: CalendarEventData
}
