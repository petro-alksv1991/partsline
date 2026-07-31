import { describe, it, expect, beforeEach } from 'vitest';
import { getEngineIds, clearEngineIdsCache, type Poster } from '../../lib/matching/engine';

/**
 * Cache mémoire de getEngineIds (kType → engineIds). Sans lui, chaque recherche payait un
 * getLinkageTargets, même quand tout le reste était déjà en cache.
 * Invariants verrouillés ici : mêmes valeurs qu'avant, et un `post` INJECTÉ (tests / scripts d'audit)
 * ne lit ni n'écrit jamais le cache — sinon une mesure hors-ligne pourrait être servie depuis la prod.
 */
function counting(ids: number[] | null): { post: Poster; calls: () => number } {
  let calls = 0;
  const post: Poster = async () => {
    calls++;
    return ids === null ? {} : { linkageTargets: [{ engines: ids.map(id => ({ id })) }] };
  };
  return { post, calls: () => calls };
}

beforeEach(() => clearEngineIdsCache());

describe('getEngineIds', () => {
  it('extrait les ids moteurs de la réponse getLinkageTargets', async () => {
    const { post } = counting([11, 22]);
    expect(await getEngineIds(1, post)).toEqual([11, 22]);
  });

  it('renvoie [] quand la réponse ne contient aucun moteur (fail-soft)', async () => {
    const { post } = counting(null);
    expect(await getEngineIds(2, post)).toEqual([]);
  });

  it('ignore les entrées sans id numérique', async () => {
    const post: Poster = async () => ({ linkageTargets: [{ engines: [{ id: 5 }, { id: null }, {}] }] });
    expect(await getEngineIds(3, post)).toEqual([5]);
  });

  it('un post INJECTÉ n\'est jamais servi depuis le cache (isolation des audits)', async () => {
    const a = counting([11]);
    await getEngineIds(42, a.post);
    await getEngineIds(42, a.post);
    expect(a.calls()).toBe(2);            // 2 appels réels : aucune mémoïsation sur transport injecté

    // ...et il n'a rien écrit non plus : un autre transport voit SA propre réponse
    const b = counting([99]);
    expect(await getEngineIds(42, b.post)).toEqual([99]);
  });

  it('clearEngineIdsCache est exposé pour les harnais', () => {
    expect(() => clearEngineIdsCache()).not.toThrow();
  });
});
