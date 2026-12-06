import logger from '@/lib/logger';
import { sendDueAppointmentReminders } from '@/lib/appointment-sms-delivery';

const log = logger.child({ module: 'appointment-reminder-scheduler' });

// A reminder goes out at most this late after it becomes due. A failed SMS is
// released again, so the next check retries it.
const CHECK_EVERY_MS = 15 * 60 * 1000;

const state = globalThis as typeof globalThis & {
  appointmentReminderScheduler?: { running: boolean };
};

async function tick(): Promise<void> {
  const scheduler = state.appointmentReminderScheduler;
  if (!scheduler || scheduler.running) return;

  scheduler.running = true;
  try {
    await sendDueAppointmentReminders();
  } catch (error) {
    log.error({ err: error }, 'Scheduled appointment reminder run failed');
  } finally {
    scheduler.running = false;
  }
}

export function startAppointmentReminderScheduler(): void {
  if (state.appointmentReminderScheduler) return;
  state.appointmentReminderScheduler = { running: false };

  setInterval(() => void tick(), CHECK_EVERY_MS).unref();
  void tick();

  log.info('Appointment reminder scheduler started');
}
