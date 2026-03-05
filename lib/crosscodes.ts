// lib/crosscodes.ts
export function normalizePartCode(raw: string) {
  const s = (raw || '').toUpperCase().trim();
  // усе після двокрапки вважаємо «кодом» (бренд відкидаємо)
  const afterColon = s.includes(':') ? s.split(':').pop()!.trim() : s;
  // прибираємо пробіли та роздільники
  return afterColon.replace(/\s/g, '').replace(/[^A-Z0-9]/g, '');
}