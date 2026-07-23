/**
 * Timing par requête — instrumentation perf (sprint P). Accumule des segments et produit un header
 * `Server-Timing` + un objet loggable. Coût négligeable (performance.now()), toujours actif. N'affecte JAMAIS
 * le corps de réponse (verdict inchangé).
 */
export class Timing {
  private marks = new Map<string, number>();
  private notes = new Map<string, string>();
  private readonly t0 = performance.now();

  /** Chronomètre une promesse et l'attribue au segment `label` (cumulatif si répété). */
  async wrap<T>(label: string, fn: () => Promise<T>): Promise<T> {
    const s = performance.now();
    try { return await fn(); } finally { this.add(label, performance.now() - s); }
  }
  /** Ajoute une durée (ms) au segment (ex. mesure manuelle autour d'un bloc). */
  add(label: string, ms: number): void { this.marks.set(label, (this.marks.get(label) ?? 0) + ms); }
  /** Annotation d'un segment (ex. couche de cache : mem/DB/build) — visible dans le header. */
  note(label: string, desc: string): void { this.notes.set(label, desc); }
  /** ms écoulées depuis la création (pour un chrono manuel). */
  now(): number { return performance.now() - this.t0; }

  private total(): number { return performance.now() - this.t0; }
  /** Valeur du header `Server-Timing`. */
  header(): string {
    const parts = [...this.marks].map(([k, v]) => `${k};dur=${v.toFixed(1)}${this.notes.has(k) ? `;desc="${this.notes.get(k)}"` : ''}`);
    parts.push(`total;dur=${this.total().toFixed(1)}`);
    return parts.join(', ');
  }
  /** Objet loggable { segment: ms arrondi }. */
  toObject(): Record<string, number> {
    const o: Record<string, number> = {};
    for (const [k, v] of this.marks) o[k] = Math.round(v);
    o.total = Math.round(this.total());
    return o;
  }
}
