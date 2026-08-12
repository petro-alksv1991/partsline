export const MAX_APPOINTMENT_SERVICE_TYPES = 3;

export function joinServiceTypeNames(serviceTypes: { name: string }[]): string | null {
  if (serviceTypes.length === 0) {
    return null;
  }

  return serviceTypes.map((item) => item.name).join(' · ');
}
