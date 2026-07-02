/** Tests unitaires normalizeRef (spec Phase 1). tsx, exit≠0 si échec. */
import { normalizeRef } from '../../lib/matching/normalizeRef';
let pass = 0, fail = 0;
const eq = (a: string, b: string, lbl: string) => { if (a === b) { pass++; } else { fail++; console.log(`  ❌ ${lbl}: "${a}" ≠ "${b}"`); } };
eq(normalizeRef('06H 903 137 C'), '06H903137C', 'espaces internes');
eq(normalizeRef('06H903137C'), '06H903137C', 'déjà normalisé');
eq(normalizeRef('562103768R'), '562103768R', 'stable (chiffres+lettre)');
eq(normalizeRef('WK 820/16'), 'WK82016', 'slash + espace');
eq(normalizeRef('116 050 0165/HD'), '1160500165HD', 'multi séparateurs, PAS de troncature');
eq(normalizeRef('a0022305211'), 'A0022305211', 'uppercase');
eq(normalizeRef(null), '', 'null → vide');
eq(normalizeRef('  '), '', 'espaces → vide');
console.log(`normalizeRef: PASS=${pass} FAIL=${fail}`);
if (fail > 0) process.exit(1);
