/**
 * Vérifie inferLinkageTargetType + getVehicleDetails.subLinkageTargetType (chemin lib réel).
 * Attendu : Sprinter 32870 → 'L', Golf 59067 → 'V', Passat 106635 → 'V'.
 * Запуск: npx tsx scripts/verify-linkagetype.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { inferLinkageTargetType, getVehicleDetails } from '../lib/tecdoc';

const CASES: Array<[number, string, string]> = [
  [32870,  'L', 'Sprinter LCV'],
  [59067,  'V', 'Golf VL'],
  [106635, 'V', 'Passat VL'],
];

async function main() {
  let fail = 0;
  for (const [kt, expected, label] of CASES) {
    const inferred = await inferLinkageTargetType(kt);
    const details  = await getVehicleDetails(kt);
    const fromDetails = details?.subLinkageTargetType ?? '(null)';
    const ok = inferred === expected && fromDetails === expected;
    if (!ok) fail++;
    console.log(`  ${ok ? '✓' : '✗'} kType ${kt} (${label}): infer=${inferred} details=${fromDetails} (attendu ${expected})`);
  }
  console.log(fail === 0 ? '\n✓ TOUS VERTS' : `\n✗ ${fail} échec(s)`);
  process.exit(fail === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
