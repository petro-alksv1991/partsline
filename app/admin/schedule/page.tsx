'use client'

import 'react-big-calendar/lib/css/react-big-calendar.css'
import { Calendar, momentLocalizer, Views, SlotInfo } from 'react-big-calendar'
import moment from 'moment'
import 'moment/locale/uk'
import { useState, useCallback, useMemo, useEffect, useTransition } from 'react'
import { useModal } from '@/context/ModalContext'
import { EventModal, type EventFormData } from '@/components/schedule/EventModal'
import { getSchedules } from '@/actions/admin/schedule.action'

type CalendarEvent = {
  id: string
  title: string
  start: Date
  end: Date
  data: EventFormData
}


const today = new Date();
const localizer = momentLocalizer(moment);

export default function SchedulePage() {
  const { openModal } = useModal()
  const [isPending, startTransition] = useTransition()
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [date, setDate] = useState(today)
  const view = Views.MONTH

  useEffect(() => {
    startTransition(async () => {  
      try {
        const schedules = await getSchedules();
        if (schedules.length > 0) {
          setEvents(schedules.map((schedule) => ({
            id: schedule.eventId,
            title: schedule.carNumber,
            start: new Date(schedule.startDate),
            end: new Date(schedule.endDate),
            data: {
              carNumber: schedule.carNumber,
              clientName: schedule.name,
              phone: schedule.phone,
              time: schedule.time,
              description: schedule.description,
            },
          })))
        }
      
      } catch (error) {}
  
    })
  }, [])


  const handleNavigate = useCallback((newDate: Date) => {
    setDate(newDate)
  }, [])

  const handleSelectSlot = useCallback(
    (slot: SlotInfo) => {
      openModal(
        <EventModal
          initialData={{ time: moment(slot.start).format('HH:mm') }}
          onSave={(data) => {
            const start = new Date(slot.start)
            const end = new Date(slot.end)
            setEvents((prev) => [
              ...prev,
              {
                id: crypto.randomUUID(),
                title: `${data.carNumber} — ${data.clientName}`,
                start,
                end,
                data,
              },
            ])
          }}
        />,
        { title: 'Створити запис' }
      )
    },
    [openModal]
  )

  const handleSelectEvent = useCallback(
    (event: CalendarEvent) => {
      openModal(
        <EventModal
          initialData={event.data}
          isEditing
          onSave={(data) => {
            const start = new Date(event.start)
            const end = new Date(event.end)

            setEvents((prev) =>
              prev.map((e) =>
                e.id === event.id
                  ? {
                    ...e,
                    title: `${data.carNumber} — ${data.clientName}`,
                    start,
                    end,
                    data,
                  }
                  : e
              )
            )
          }}
          onDelete={() => {
            setEvents((prev) => prev.filter((e) => e.id !== event.id))
          }}
        />,
        { title: 'Редагування запису' }
      )
    },
    [openModal]
  )

  const { messages } = useMemo(
    () => ({
      messages: {
        allDay: 'Весь день',
        previous: '‹',
        next: '›',
        today: 'Сьогодні',
        month: 'Місяць',
        week: 'Тиждень',
        day: 'День',
        agenda: 'Порядок денний',
        date: 'Дата',
        time: 'Час',
        event: 'Подія',
        noEventsInRange: 'Немає подій у цьому діапазоні',
        showMore: (total: number) => `+${total} ще`,
      },
    }),
    []
  )
  return (
    <div className="flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Графік</h1>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex-1 min-h-[600px]">
        <Calendar
          localizer={localizer}
          events={events}
          date={date}
          onNavigate={handleNavigate}
          view={view}
          views={[Views.MONTH]}
          selectable
          onSelectEvent={handleSelectEvent}
          onSelectSlot={handleSelectSlot}
          eventPropGetter={(event) => ({
            style: {
              backgroundColor: event.color ?? '#3b82f6',
              borderRadius: '6px',
              border: 'none',
              color: '#fff',
              fontSize: '12px',
              padding: '2px 6px',
            },
          })}
          messages={messages}
          style={{ height: '100%', minHeight: 580 }}
          popup
        />
      </div>
    </div>
  )
}
