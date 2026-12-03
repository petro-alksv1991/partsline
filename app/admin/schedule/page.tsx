'use client';

import 'react-big-calendar/lib/css/react-big-calendar.css';
import './calendar.css';
import { Calendar, momentLocalizer, Views, SlotInfo } from 'react-big-calendar';
import moment from 'moment';
import 'moment/locale/uk';
import { useState, useCallback, useMemo, useEffect, useTransition } from 'react';

moment.locale('uk');
import { useModal } from '@/context/ModalContext';
import { EventModal } from '@/components/schedule/EventModal';
import { Button } from '@/components/ui/button';
import {
  getSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  updateScheduleStatus,
} from '@/actions/admin/schedule.action';
import { type CalendarEvent, type EventFormData } from '@/types/schedule.type';
import { DEFAULT_EVENT_DURATION } from '@/validators/schedule.schema';
import {
  addMinutes,
  BUSINESS_TIME_ZONE,
  businessNow,
  combineBusinessDateAndTime,
  toBusinessTime,
} from '@/utils/common/business-time.utils';
import { toast } from 'sonner';
import {
  isAwaitingConfirmation,
  isStaffCreatedAppointment,
  type AppointmentDecisionFields,
} from '@/utils/common/appointment-status.utils';
import { Status } from '@/utils/common/status-action.utils';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { PlusIcon } from 'lucide-react';

const SCHEDULE_POLL_INTERVAL_MS = 15_000;

function buildEventTitle(name: string, serviceTypeName: string | null) {
  return serviceTypeName ? `${name} · ${serviceTypeName}` : name;
}

function getEventColor(schedule: AppointmentDecisionFields) {
  if (schedule.status === 'REJECTED') return '#9ca3af';
  if (isStaffCreatedAppointment(schedule)) return '#3b82f6';
  if (schedule.status === 'ACCEPTED') return '#22c55e';
  return '#f59e0b';
}

function mapScheduleToEvent(
  schedule: Awaited<ReturnType<typeof getSchedules>>[number],
): CalendarEvent {
  const color = getEventColor(schedule);

  return {
    id: schedule.id,
    title: buildEventTitle(schedule.name, schedule.serviceTypeName),
    start: toBusinessTime(schedule.startDate),
    end: toBusinessTime(schedule.endDate),
    color,
    data: {
      carNumber: schedule.carNumber,
      name: schedule.name,
      customer_phone: schedule.phone,
      description: schedule.description,
      status: schedule.status,
      source: schedule.source,
      serviceTypeIds: schedule.serviceTypeIds,
      serviceTypeName: schedule.serviceTypeName,
      serviceTypeNames: schedule.serviceTypeNames,
    },
  };
}

const localizer = momentLocalizer(moment);

function createDayTime(hours: number, minutes: number): Date {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}

/** Turns the wall clock picked in the calendar into the stored instants. */
function buildScheduleDates(date: Date, time: string, durationMinutes: number) {
  const start = combineBusinessDateAndTime(date, time);
  const end = addMinutes(start, durationMinutes);
  return { start, end };
}

function getDefaultTime() {
  return moment(businessNow()).format('HH:mm');
}

function resolveSlotDateTime(slot: SlotInfo, view: (typeof Views)[keyof typeof Views]) {
  const now = moment(businessNow());
  let mStart = moment(slot.start);
  let mEnd = moment(slot.end);

  if (view === Views.MONTH) {
    const diffDays = mEnd.diff(mStart, 'days');
    if (diffDays <= 1) {
      mStart = mStart.hour(now.hour()).minute(now.minute()).second(0);
      mEnd = mStart.clone().add(DEFAULT_EVENT_DURATION, 'minutes');
    }
  }

  const duration = Math.max(DEFAULT_EVENT_DURATION, mEnd.diff(mStart, 'minutes'));

  return {
    date: mStart.toDate(),
    time: mStart.format('HH:mm'),
    duration,
    start: mStart.toDate(),
    end: mEnd.toDate(),
  };
}

export default function SchedulePage() {
  const { openModal } = useModal();
  const [isPending, startTransition] = useTransition();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [date, setDate] = useState(() => businessNow());
  const [view, setView] = useState(Views.WEEK);
  const [mounted, setMounted] = useState(false);

  const calendarBounds = useMemo(
    () => ({
      min: createDayTime(8, 0),
      max: createDayTime(21, 0),
    }),
    [],
  );

  const fetchEvents = useCallback(() => {
    startTransition(async () => {
      try {
        const schedules = await getSchedules();
        setEvents(schedules.map(mapScheduleToEvent));
      } catch (error) {
        console.error('[schedule] Failed to fetch events:', error);
      }
    });
  }, [startTransition]);

  useEffect(() => {
    setMounted(true);
    fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    const intervalId = window.setInterval(fetchEvents, SCHEDULE_POLL_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [fetchEvents]);

  const handleNavigate = useCallback((newDate: Date) => {
    setDate(newDate);
  }, []);

  const handleViewChange = useCallback((newView) => {
    setView(newView);
  }, []);

  const handleCreateEvent = useCallback(
    (data: EventFormData, durationMinutes: number) => {
      const { start, end } = buildScheduleDates(data.date, data.time, durationMinutes);

      startTransition(async () => {
        const result = await createSchedule({
          carNumber: data.carNumber,
          name: data.name,
          phone: data.customer_phone,
          description: data.description,
          startDate: start,
          endDate: end,
        });

        if (await handleAdminActionResult(result)) return;

        if (result.status === Status.ERROR) {
          toast.error(result.message);
          return;
        }
        if (result.message.includes('SMS не надіслано')) {
          toast.warning(result.message);
        }
        fetchEvents();
      });
    },
    [startTransition, fetchEvents],
  );

  const openCreateModal = useCallback(
    (initialData: Partial<EventFormData>, durationMinutes = DEFAULT_EVENT_DURATION) => {
      openModal(
        <EventModal
          initialData={initialData}
          durationMinutes={durationMinutes}
          onSave={handleCreateEvent}
        />,
        { title: 'Створити запис' },
      );
    },
    [openModal, handleCreateEvent],
  );

  const handleSelectSlot = useCallback(
    (slot: SlotInfo) => {
      const { date: slotDate, time: slotTime, duration } = resolveSlotDateTime(slot, view);
      openCreateModal({ date: slotDate, time: slotTime }, duration);
    },
    [openCreateModal, view],
  );

  const handleAddEvent = useCallback(() => {
    openCreateModal({ date, time: getDefaultTime() });
  }, [openCreateModal, date]);

  const handleSelectEvent = useCallback(
    (event: CalendarEvent) => {
      const isPendingOnlineRequest = isAwaitingConfirmation(event.data);

      openModal(
        <EventModal
          initialData={{
            ...event.data,
            date: event.start,
            time: moment(event.start).format('HH:mm'),
          }}
          durationMinutes={moment(event.end).diff(moment(event.start), 'minutes')}
          isEditing
          serviceTypeNames={event.data.serviceTypeNames}
          isPendingOnlineRequest={isPendingOnlineRequest}
          onSave={(data, durationMinutes) => {
            const { start, end } = buildScheduleDates(data.date, data.time, durationMinutes);

            startTransition(async () => {
              const result = await updateSchedule(event.id, {
                carNumber: data.carNumber,
                name: data.name,
                phone: data.customer_phone,
                description: data.description,
                startDate: start,
                endDate: end,
              });
              if (await handleAdminActionResult(result)) return;

              if (result.status === Status.ERROR) {
                toast.error(result.message);
                return;
              }
              fetchEvents();
            });
          }}
          onAccept={() => {
            startTransition(async () => {
              const result = await updateScheduleStatus(event.id, 'ACCEPTED');
              if (await handleAdminActionResult(result)) return;

              if (result.status === Status.ERROR) {
                toast.error(result.message);
                return;
              }
              if (result.message.includes('SMS не надіслано')) {
                toast.warning(result.message);
              } else {
                toast.success(result.message);
              }
              fetchEvents();
            });
          }}
          onReject={() => {
            startTransition(async () => {
              const result = await updateScheduleStatus(event.id, 'REJECTED');
              if (await handleAdminActionResult(result)) return;

              if (result.status === Status.ERROR) {
                toast.error(result.message);
                return;
              }
              if (result.message.includes('SMS не надіслано')) {
                toast.warning(result.message);
              } else {
                toast.success(result.message);
              }
              fetchEvents();
            });
          }}
          onDelete={() => {
            startTransition(async () => {
              const result = await deleteSchedule(event.id);
              if (await handleAdminActionResult(result)) return;
              fetchEvents();
            });
          }}
        />,
        {
          title: isPendingOnlineRequest ? 'Запит на запис' : 'Редагування запису',
        },
      );
    },
    [openModal, startTransition, fetchEvents],
  );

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
    [],
  );
  return (
    <div className="flex flex-col gap-4 h-full">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col">
          <h1 className="text-xl font-semibold text-gray-900">Графік</h1>
          <p className="text-sm text-gray-500">Час у таймзоні {BUSINESS_TIME_ZONE}</p>
        </div>
        <Button
          onClick={handleAddEvent}
          disabled={isPending}
          className="h-9 w-full sm:w-auto"
        >
          <PlusIcon data-icon="inline-start" />
          Додати запис
        </Button>
      </div>
      <div className="schedule-calendar-scroll flex-1 min-h-[600px] overflow-x-auto rounded-2xl border border-gray-100 bg-white p-2 shadow-sm sm:p-4">
        {mounted ? (
          <Calendar
            localizer={localizer}
            events={events}
            date={date}
            onNavigate={handleNavigate}
            view={view}
            onView={handleViewChange}
            views={[Views.MONTH, Views.WEEK, Views.DAY]}
            selectable
            onSelectEvent={handleSelectEvent}
            onSelectSlot={handleSelectSlot}
            eventPropGetter={(event) => ({
              style: {
                backgroundColor: event.color ?? '#3b82f6',
                borderRadius: '6px',
                color: '#fff',
                fontSize: '12px',
                padding: '2px 6px',
              },
            })}
            messages={messages}
            style={{ height: '100%', minHeight: 580 }}
            popup
            min={calendarBounds.min}
            max={calendarBounds.max}
          />
        ) : (
          <div className="h-full min-h-[580px] animate-pulse rounded-lg bg-gray-100" aria-hidden />
        )}
      </div>
    </div>
  );
}
