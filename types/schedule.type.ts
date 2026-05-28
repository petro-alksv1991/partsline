export type EventFormData = {
    name: string;
    carNumber: string;
    client_contact: string;
    description: string;
}
export type CalendarEvent = {
  id: number
  title: string
  start: Date
  end: Date
  data: EventFormData
}
