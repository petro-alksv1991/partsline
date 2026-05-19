import { Schedule } from '@prisma/client'
export type EventFormData = Omit<Schedule, 'id' | 'startDate' | 'endDate'>

export type CalendarEvent = {
  id: number
  title: string
  start: Date
  end: Date
  data: EventFormData
}
