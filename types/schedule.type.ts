export type EventFormData = {
    name: string;
    carNumber: string;
    clientContact: string;
    description: string;
}
export type CalendarEvent = {
  id: number
  title: string
  start: Date
  end: Date
  data: EventFormData
}
