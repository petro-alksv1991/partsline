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
>

export type CalendarEvent = {
  id: number
  title: string
  start: Date
  end: Date
  data: CalendarEventData
}
