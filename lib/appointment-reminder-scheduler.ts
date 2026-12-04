import logger from '@/lib/logger';
import { sendDueAppointmentReminders } from '@/lib/appointment-sms-delivery';
import { toBusinessTime } from '@/utils/common/business-time.utils';

const log = logger.child({ module: 'appointment-reminder-scheduler' });

const CHECK_EVERY_MS = 60 * 60 * 1000;
// Two hourly checks always fall inside 12:00–13:59 Paris, so one failed run gets a retry.
// Later in the day a reminder could arrive right after the confirmation SMS.
const WINDOW_START_HOUR = 12;
const WINDOW_END_HOUR = 14;

const state = globalThis as typeof globalThis & {
  appointmentReminderScheduler?: { lastRunDay: string | null };
};

async function tick(): Promise<void> {
  const scheduler = state.appointmentReminderScheduler;
  if (!scheduler) return;

  const paris = toBusinessTime(new Date());
  const hour = paris.getHours();
  const day = `${paris.getFullYear()}-${paris.getMonth() + 1}-${paris.getDate()}`;

  if (hour < WINDOW_START_HOUR || hour >= WINDOW_END_HOUR || scheduler.lastRunDay === day) return;

  try {
    const result = await sendDueAppointmentReminders();
    if (result.failed === 0) scheduler.lastRunDay = day;
  } catch (error) {
    log.error({ err: error }, 'Scheduled appointment reminder run failed');
  }
}

export function startAppointmentReminderScheduler(): void {
  if (state.appointmentReminderScheduler) return;
  state.appointmentReminderScheduler = { lastRunDay: null };

  setInterval(() => void tick(), CHECK_EVERY_MS).unref();
  void tick();

  log.info('Appointment reminder scheduler started');
}
