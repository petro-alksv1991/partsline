const PNG = 'image/png';
const JPEG = new Set(['image/jpeg', 'image/jpg']);

export const MANUFACTURER_IMAGE_ACCEPT = '.png,.jpg,.jpeg,image/png,image/jpeg';
export const MANUFACTURER_IMAGE_ERROR = 'Дозволені лише зображення PNG, JPG або JPEG';

export function isAllowedManufacturerImage(name: string, type: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'png') return type === PNG;
  if (ext === 'jpg' || ext === 'jpeg') return JPEG.has(type);
  return false;
}
