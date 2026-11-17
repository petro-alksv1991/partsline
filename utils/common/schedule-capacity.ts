export const APPOINTMENT_SLOT_CAPACITY = 2;

export type TimeInterval = {
  start: number;
  end: number;
};

export function isIntervalAtCapacity(
  intervals: TimeInterval[],
  start: number,
  end: number,
  capacity = APPOINTMENT_SLOT_CAPACITY,
): boolean {
  if (end <= start || capacity <= 0) {
    return false;
  }

  const points: { time: number; delta: number }[] = [];

  for (const interval of intervals) {
    const overlapStart = Math.max(interval.start, start);
    const overlapEnd = Math.min(interval.end, end);

    if (overlapStart < overlapEnd) {
      points.push({ time: overlapStart, delta: 1 });
      points.push({ time: overlapEnd, delta: -1 });
    }
  }

  points.sort((left, right) => left.time - right.time || left.delta - right.delta);

  let current = 0;

  for (const point of points) {
    current += point.delta;

    if (current >= capacity) {
      return true;
    }
  }

  return false;
}
