import { describe, it, expect } from 'vitest';
import { fetchLinkedLegacyIds, TecdocPartialError, type Poster } from '../../lib/matching/engine';

/**
 * ROBUSTESSE de la jointure-inverse V4 (construction du set lié d'un véhicule).
 *
 * Avant : chaque appel HTTP raté renvoyait silencieusement « rien », indiscernable de « aucun article
 * lié ». Le set tronqué qui en résultait était ensuite mis en cache (mémoire + base, 30 jours) → des
 * pièces disparaissaient durablement pour ce véhicule, sans aucune trace. Ces tests verrouillent les
 * deux garde-fous : réessais sur échec transitoire, et remontée de l'échec définitif en mode `strict`
 * (le mode utilisé par le build, seul autorisé à écrire le cache).
 */
const okBody = (ids: number[]) => ({ articles: [{ articleNumber: 'X', genericArticles: ids.map(id => ({ legacyArticleId: id })) }] });

/** Poster qui échoue les `failFirst` premiers appels, puis répond. */
function flaky(failFirst: number, ids: number[]): { post: Poster; calls: () => number } {
  let calls = 0;
  const post: Poster = async () => {
    calls++;
    if (calls <= failFirst) throw new Error('TecDoc HTTP 429');
    return okBody(ids);
  };
  return { post, calls: () => calls };
}

describe('jointure-inverse — réessais sur échec transitoire', () => {
  it('un échec passager est rattrapé : le set est COMPLET', async () => {
    const f = flaky(1, [11, 22]);
    const linked = await fetchLinkedLegacyIds(1, [100], { engineIds: [], post: f.post, strict: true });
    expect([...linked].sort()).toEqual([11, 22]);
    expect(f.calls()).toBe(2);                        // 1 échec + 1 succès
  });

  it('deux échecs consécutifs sont encore rattrapés (3 tentatives)', async () => {
    const f = flaky(2, [7]);
    const linked = await fetchLinkedLegacyIds(1, [100], { engineIds: [], post: f.post, strict: true });
    expect([...linked]).toEqual([7]);
    expect(f.calls()).toBe(3);
  });
});

describe('jointure-inverse — échec DÉFINITIF', () => {
  const always: Poster = async () => { throw new Error('TecDoc HTTP 503'); };

  it('en mode strict : lève TecdocPartialError (→ le build ne mettra rien en cache)', async () => {
    await expect(fetchLinkedLegacyIds(1, [100], { engineIds: [], post: always, strict: true }))
      .rejects.toBeInstanceOf(TecdocPartialError);
  });

  it('l\'erreur porte le set PARTIEL et le compte d\'échecs', async () => {
    // 2 cibles (P + 1 moteur) : la 1re répond, la 2e échoue définitivement.
    let n = 0;
    const halfDown: Poster = async () => { n++; if (n === 1) return okBody([5]); throw new Error('503'); };
    try {
      await fetchLinkedLegacyIds(1, [100], { engineIds: [9], post: halfDown, strict: true });
      expect.unreachable('aurait dû lever');
    } catch (e) {
      expect(e).toBeInstanceOf(TecdocPartialError);
      const err = e as TecdocPartialError;
      expect([...err.partial]).toEqual([5]);          // ce qui a pu être obtenu reste exploitable
      expect(err.failed).toBe(1);
      expect(err.total).toBe(2);
    }
  });

  it('SANS strict : comportement d\'avant préservé (partiel silencieux, aucune exception)', async () => {
    const linked = await fetchLinkedLegacyIds(1, [100], { engineIds: [], post: always });
    expect(linked.size).toBe(0);
  });
});
