'use client'

import 'react-big-calendar/lib/css/react-big-calendar.css'
import { Calendar, momentLocalizer, Views, SlotInfo } from 'react-big-calendar'
import moment from 'moment'
import 'moment/locale/uk'
import { useState, useCallback, useMemo } from 'react'

moment.locale('uk')
const localizer = momentLocalizer(moment)


const today = new Date()
export default function SchedulePage() {
    const [events, setEvents] = useState([])
    const [selectedEvent, setSelectedEvent] = useState(null)
    const [selectedSlot, setSelectedSlot] = useState(null)
    const [date, setDate] = useState(today)
    const view = Views.MONTH

    const handleNavigate = useCallback((newDate: Date) => {
        setDate(newDate)
    }, [])

    const handleSelectEvent = useCallback((event) => {
    }, [])

    const handleSelectSlot = useCallback((slot: SlotInfo) => {
    }, [])

    const { messages } = useMemo(() => ({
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
    }), [])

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
