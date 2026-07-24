import { describe, it, expect } from 'vitest';
import {
  getRefs, extractEngineCode, matchAndScoreOemSet, buildOemSet, isSubcomponentDescription, normalize,
} from '../../lib/oem-match';

describe('getRefs — extraction sku/code/crossCode', () => {
  it('concatène sku, code et crossCode splitté sur , ; et retours ligne', () => {
    expect(getRefs({ sku: 'S1', code: 'C1', crossCode: 'A1,B2;C3\nD4' })).toEqual(['S1', 'C1', 'A1', 'B2', 'C3', 'D4']);
  });

  it('retire le préfixe de marque « LABEL: code » (toute casse, accents, &)', () => {
    expect(getRefs({ sku: null, code: null, crossCode: 'Bendix: 123456' })).toEqual(['123456']);
    expect(getRefs({ sku: null, code: null, crossCode: 'BORG & BECK: ABC1' })).toEqual(['ABC1']);
    expect(getRefs({ sku: null, code: null, crossCode: 'AD KÜHNER: 707070' })).toEqual(['707070']);
  });

  it('ne zappe PAS un label purement numérique (protection contre le faux zippage)', () => {
    // label sans lettre → ce n'est pas une marque, on ne coupe pas
    expect(getRefs({ sku: null, code: null, crossCode: '12345:678' })).toEqual(['12345:678']);
  });

  it('anomalie F1 : une ref finissant par ":" n\'est pas tronquée', () => {
    expect(getRefs({ sku: null, code: null, crossCode: '8K0 407 509 R:' })).toEqual(['8K0 407 509 R:']);
  });
});

describe('extractEngineCode — ancrage en tête d\'OEM Mercedes', () => {
  it('lit les 3 premiers chiffres après un « A » optionnel', () => {
    expect(extractEngineCode('A6420923001')).toBe('642');
    expect(extractEngineCode('A6510903152')).toBe('651');
    expect(extractEngineCode('9064210400')).toBe('906'); // châssis Sprinter, pas un code moteur — neutre
  });

  it('renvoie null si la ref ne commence pas par un chiffre (hors « A »)', () => {
    expect(extractEngineCode('F026402838')).toBeNull();
    expect(extractEngineCode('WK82016')).toBeNull();
  });

  it('ne matche PAS « 642 » en position interne (protection collision suffixe)', () => {
    expect(extractEngineCode('9064210400')).not.toBe('642');
  });
});

describe('matchAndScoreOemSet — sémantique -1/0/1/2', () => {
  const p = (crossCode: string) => ({ sku: null, code: null, crossCode });

  it('-1 sans aucun collision avec le set', () => {
    expect(matchAndScoreOemSet(p('ZZZ999'), new Set(['ABC123']), '651')).toBe(-1);
  });

  it('2 quand un OEM confirme la famille moteur', () => {
    expect(matchAndScoreOemSet(p('A6510903152'), new Set(['A6510903152']), '651')).toBe(2);
  });

  it('0 quand le seul collision pointe une famille incompatible', () => {
    expect(matchAndScoreOemSet(p('A6420923001'), new Set(['A6420923001']), '651')).toBe(0);
  });

  it('l\'incompatible ÉCRASE le neutre (régression Math.max documentée)', () => {
    const set = new Set(['108288', 'A6420923001'].map(normalize));
    expect(matchAndScoreOemSet(p('108288,A6420923001'), set, '651')).toBe(0);
  });

  it('1 (neutre) sans enginePrefix ou prefix hors ENGINE_FAMILIES', () => {
    expect(matchAndScoreOemSet(p('ABC123'), new Set(['ABC123']))).toBe(1);
    expect(matchAndScoreOemSet(p('ABC123'), new Set(['ABC123']), 'XYZ')).toBe(1);
  });
});

describe('buildOemSet — blocklist sous-composants', () => {
  const art = (n: string, oes: string[], desc?: string) => ({
    articleNumber: n, oemNumbers: oes.map(o => ({ articleNumber: o })), genericArticleDescription: desc,
  });

  it('détecte les descriptions de sous-composants avec accents', () => {
    expect(isSubcomponentDescription("Joint d'étanchéité, arbre du compresseur")).toBe(true);
    expect(isSubcomponentDescription('Galet tendeur')).toBe(true);
    expect(isSubcomponentDescription('Filtre à huile')).toBe(false);
    expect(isSubcomponentDescription(null)).toBe(false);
  });

  it("exclut les oemNumbers d'un sous-composant mais garde TOUJOURS son n° d'article", () => {
    const set = buildOemSet(
      [art('SUB1', ['MULTI-FIT-1'], "Joint d'étanchéité"), art('REAL1', ['OE1'], 'Filtre à huile')],
      { excludeSubcomponentOems: true },
    );
    expect(set.has('SUB1')).toBe(true);       // n° d'article : toujours
    expect(set.has('MULTIFIT1')).toBe(false); // OEM du sous-composant : exclu
    expect(set.has('OE1')).toBe(true);
  });

  it('sans l\'option, tous les oemNumbers entrent (comportement legacy)', () => {
    const set = buildOemSet([art('SUB1', ['MULTI-FIT-1'], "Joint d'étanchéité")]);
    expect(set.has('MULTIFIT1')).toBe(true);
  });
});
