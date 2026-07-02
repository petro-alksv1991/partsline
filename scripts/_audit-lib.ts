/**
 * ÉTAPE 0 — Infra de capture des réponses TecDoc BRUTES pour l'audit sku/troncature.
 * Chaque appel TecDoc passe par tecdocRaw() qui enregistre la paire {request, response}
 * INTÉGRALE (tous les champs, sans filtrage) dans docs/.tecdoc-raw-responses.json.
 * LECTURE SEULE côté DB. Prod DB via DATABASE_URL (env), sslmode strippé.
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const url = process.env.DATABASE_URL ?? '';
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }),
});

const BASE = process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0';
const ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';
const API_KEY = process.env.TECDOC_API_KEY!;
export const PROVIDER = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);

export type Capture = { label: string; ts: string; request: unknown; response: unknown; error?: string };
const captures: Capture[] = [];
export function getCaptures() { return captures; }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0;
async function throttle() { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }

/** POST brut vers TecDoc + capture intégrale requête/réponse. Retente 3× sur erreur réseau. */
export async function tecdocRaw(label: string, body: Record<string, unknown>): Promise<any> {
  for (let attempt = 0; attempt < 4; attempt++) {
    await throttle();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      const res = await fetch(`${BASE}${ENDPOINT}`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'X-Api-Key': API_KEY },
        body: JSON.stringify(body),
      }).finally(() => clearTimeout(timer));
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        if (res.status >= 500 && attempt < 3) { await sleep(700 * (attempt + 1)); continue; }
        const cap: Capture = { label, ts: new Date().toISOString(), request: body, response: null, error: `HTTP ${res.status}: ${text.slice(0, 300)}` };
        captures.push(cap); return null;
      }
      const json = await res.json();
      captures.push({ label, ts: new Date().toISOString(), request: body, response: json });
      return json;
    } catch (e: any) {
      if (attempt < 3) { await sleep(700 * (attempt + 1)); continue; }
      captures.push({ label, ts: new Date().toISOString(), request: body, response: null, error: `NET: ${e?.message ?? String(e)}` });
      return null;
    }
  }
  return null;
}

/** getArticles par véhicule (linkage) — réponse brute complète. */
export function bodyArticlesByVehicle(kType: number, nodeIds: number[], linkageTargetType = 'P', perPage = 1000) {
  return {
    getArticles: {
      articleCountry: 'FR', provider: PROVIDER, lang: 'fr', perPage, page: 1,
      includeOEMNumbers: true, includeGenericArticles: true,
      linkageTargetId: kType, linkageTargetType,
      ...(nodeIds.length ? { assemblyGroupNodeIds: nodeIds } : {}),
    },
  };
}

/** searchType=0 exact — le n° d'article existe-t-il dans TecDoc ? (option: filtré par kType). */
export function bodyArticleExact(articleNumber: string, kType?: number, linkageTargetType = 'P') {
  return {
    getArticles: {
      articleCountry: 'FR', provider: PROVIDER, lang: 'fr', perPage: 5, page: 1,
      includeOEMNumbers: true, includeMisc: true,
      searchQuery: articleNumber, searchType: 0, searchMatchType: 'exact',
      ...(kType !== undefined ? { linkageTargetId: kType, linkageTargetType } : {}),
    },
  };
}

/** Fusionne les captures dans docs/.tecdoc-raw-responses.json (structuré par section). */
export function flushCaptures(section: string) {
  const file = path.join(process.cwd(), 'docs', '.tecdoc-raw-responses.json');
  let doc: Record<string, unknown> = {};
  if (fs.existsSync(file)) { try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { doc = {}; } }
  doc[section] = { generatedAt: new Date().toISOString(), count: captures.length, captures };
  fs.writeFileSync(file, JSON.stringify(doc, null, 2));
  console.log(`\n[capture] ${captures.length} paires requête/réponse → docs/.tecdoc-raw-responses.json (section "${section}")`);
}

export const norm = (r: string) => r.toUpperCase().replace(/[^A-Z0-9]/g, '');
