import { describe, it, expect } from 'vitest';
import {
  extractDimsFromText, toBrakeCrit, isUsableForGate, localDimsHardMismatch,
} from '../../lib/matching/dimension-extract';

/**
 * Fixtures = descriptions RÉELLES relevées en production le 2026-08-02 (copiées verbatim).
 * Le but n'est pas de couvrir des cas théoriques mais de prouver l'extraction sur nos vraies fiches,
 * y compris le piège des cotes d'EMBALLAGE en cm qui pollue les descriptions TecDoc.
 */

// ── Shafer (format « libellé (repère) - valeur ») ──────────────────────────────
const SX1845NB = "Fabricant - Shafer Longueur (A) - 305 Largeur (B) - 146 Hauteur (H) - 87 Type de filtre - Air Type de filtre - Panneau";
const SX1845   = "Fabricant - Shafer Longueur (A) - 352 Largeur (B) - 265 Hauteur (H) - 58 Type de filtre - Air Type de filtre - Panneau";
const SB24008  = "Fabricant Shafer Largeur [mm] - 98,7 Épaisseur [mm] - 18,5 Compatible avec capteur d'usure - Oui Capteur d'usure - Non Hauteur [mm] - 49 Côté d'installation - Arrière";
const SB29192  = "Fabricant Shafer Largeur [mm] - 163,2 Épaisseur [mm] - 20,8 Utilisé avec témoin d'usure - Oui Témoin d'usure - Non Hauteur [mm] - 67 Côté de montage - avant";
const FM912    = "Fabricant Shafer Diamètre de sortie (G) - 8 Diamètre extérieur (A) - 87 Diamètre d'entrée (F) - 10 Hauteur (H) - 100 Type de filtre - Carburant (avec capteur et fil) Variante de filtre - Type 2";

// ── TecDoc (format « libellé [mm] valeur »), AVEC cotes d'emballage en cm ──────
const LX1845 = "Fabricant KNECHT Numéro du fabricant LX 1845 Longueur [mm] 352 Poids net [g] 540,0 Largeur de l'emballage [cm] 75,0 Type de filtre Cartouche filtrante Hauteur [mm] 57,3 Longueur globale 352,0 Largeur [mm] 264,0 Largeur 1 [mm] 264,0 Hauteur [mm] 57 Matériau joint Mousse/Mousse rigide Longueur de l'emballage [cm] 29,0 Hauteur de l'emballage [cm] 36,50 Largeur de l'emballage [cm] 7,50";
const GDB1697 = "Fabricant TRW Numéro du fabricant GDB1697 Axe de carrosserie Arrière approbation E9 90R - 01708/026 Matériau Low-Metallic Largeur [mm] 136,9 Hauteur [mm] 63,1 Épaisseur [mm] 19,8 Système de freinage BOSCH";
const A6510903152 = "Largeur de l'emballage [cm] 9,30 Hauteur de l'emballage [cm] 127,0 Poids net [g] 403,0 Longueur de l'emballage [cm] 93,0 Type de filtre Câblé Diamètre [mm] 90,6 Diamètre du boîtier [mm] 86,5 Hauteur 1 [mm] 100,0 Hauteur [mm] 123,8";

describe('extraction — format Shafer', () => {
  it('panneau : longueur / largeur / hauteur', () => {
    const d = extractDimsFromText(SX1845NB);
    expect([d.l, d.w, d.h]).toEqual([305, 146, 87]);
    expect(d.format).toBe('shafer');
    expect(d.fields).toBe(3);
  });

  it('plaquette : largeur / hauteur + essieu (« Côté d\'installation - Arrière »)', () => {
    const d = extractDimsFromText(SB24008);
    expect([d.w, d.h]).toEqual([98.7, 49]);
    expect(d.axle).toBe('AR');
  });

  it('plaquette : essieu avant en minuscules (« Côté de montage - avant »)', () => {
    expect(extractDimsFromText(SB29192).axle).toBe('AV');
  });

  it('filtre cylindrique : diamètre extérieur + hauteur, sans confondre entrée/sortie', () => {
    const d = extractDimsFromText(FM912);
    expect(d.od).toBe(87);
    expect(d.h).toBe(100);
    // Ø entrée 10 / sortie 8 sont sous le seuil de plausibilité → ignorés, pas pris pour des cotes
    expect(d.id).toBeNull();
  });
});

describe('extraction — format TecDoc et PIÈGE des cotes d\'emballage', () => {
  it('lit la pièce (352×264×57) et JAMAIS le carton (75 / 29 / 36,5 cm)', () => {
    const d = extractDimsFromText(LX1845);
    expect(d.l).toBe(352);
    expect(d.w).toBe(264);
    expect(d.h).toBe(57.3);
    expect([d.l, d.w, d.h]).not.toContain(75);
    expect([d.l, d.w, d.h]).not.toContain(29);
    expect([d.l, d.w, d.h]).not.toContain(36.5);
  });

  it('fiche massivement composée de cotes d\'emballage : seule la pièce sort', () => {
    const d = extractDimsFromText(A6510903152);
    expect(d.od).toBe(86.5);      // « Diamètre du boîtier [mm] 86,5 »
    expect(d.h).toBe(123.8);
    expect(d.w).toBeNull();       // aucune largeur de PIÈCE dans cette fiche (que de l'emballage)
  });

  it('plaquette TecDoc : essieu via « Axe de carrosserie Arrière »', () => {
    const d = extractDimsFromText(GDB1697);
    expect(d.axle).toBe('AR');
    expect([d.w, d.h]).toEqual([136.9, 63.1]);
  });

  it('ne renvoie rien sur un texte sans cote (fail-open en aval)', () => {
    expect(extractDimsFromText('Filtre à huile Shafer, qualité premium').fields).toBe(0);
    expect(extractDimsFromText(null).format).toBeNull();
    expect(extractDimsFromText('').fields).toBe(0);
  });
});

describe('exploitabilité et comparaison', () => {
  it('≥2 cotes concordables requises pour armer le gate', () => {
    expect(isUsableForGate(extractDimsFromText(SX1845NB))).toBe(true);
    expect(isUsableForGate(extractDimsFromText(FM912))).toBe(true);   // od + h
    expect(isUsableForGate(extractDimsFromText('Hauteur (H) - 100'))).toBe(false); // 1 seule cote
  });

  it('CAS RÉEL SX1845 : la variante 305×146×87 est en mismatch dur avec le consensus 352×265×58', () => {
    const nb = extractDimsFromText(SX1845NB);
    const ok = extractDimsFromText(SX1845);
    const tecdoc = extractDimsFromText(LX1845);
    expect(localDimsHardMismatch(nb, ok, 4)).toBe(true);
    expect(localDimsHardMismatch(nb, tecdoc, 4)).toBe(true);
    // ...alors que la bonne variante concorde avec la référence TecDoc
    expect(localDimsHardMismatch(ok, tecdoc, 4)).toBe(false);
  });

  it('CAS RÉEL SB24008 : 98,7×49 en mismatch dur avec la plaquette arrière liée 136,9×63,1', () => {
    expect(localDimsHardMismatch(extractDimsFromText(SB24008), extractDimsFromText(GDB1697), 4)).toBe(true);
  });

  it('essieux opposés = mismatch, même sans cote partagée', () => {
    const av = extractDimsFromText(SB29192);
    const ar = extractDimsFromText(GDB1697);
    expect(localDimsHardMismatch(av, ar, 4)).toBe(true);
  });

  it('FN-SAFE : aucune cote partagée → PAS de mismatch (jamais de masquage sans preuve)', () => {
    const panneau = extractDimsFromText(SX1845NB);          // l/w/h
    const cylindre = extractDimsFromText(FM912);            // od/h... h partagé
    const seulOd = { ...cylindre, h: null };                // ne laisse que od → aucune cote commune
    expect(localDimsHardMismatch(panneau, seulOd, 4)).toBe(false);
  });

  it('tolérance ±4 mm : une variance de marque ne déclenche pas de mismatch', () => {
    const a = extractDimsFromText('Longueur (A) - 352 Largeur (B) - 265 Hauteur (H) - 58');
    const b = extractDimsFromText('Longueur [mm] 352 Largeur [mm] 264,0 Hauteur [mm] 57,3');
    expect(localDimsHardMismatch(a, b, 4)).toBe(false);
  });

  it('projection vers BrakeCrit : cotes cylindriques NON projetées (pas de Ø comparé à une largeur)', () => {
    const c = toBrakeCrit(extractDimsFromText(FM912));
    expect(c.l).toBeNull();
    expect(c.w).toBeNull();
    expect(c.h).toBe(100);
    expect(c.disc).toBeNull();
  });
});
