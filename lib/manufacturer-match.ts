export type ManufacturerMark = {
  name: string;
  image: string | null;
};

type Needle = {
  needle: string;
  manufacturer: ManufacturerMark;
  index: number;
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function needlesFor(manufacturer: ManufacturerMark, index: number): Needle[] {
  const name = manufacturer.name.trim();
  if (!name) return [];

  const needles: Needle[] = [{ needle: name, manufacturer, index }];
  const alias = name.match(/^(.*?)\s*\((.*?)\)\s*$/);
  if (!alias) return needles;

  const main = alias[1].trim();
  const extra = alias[2].trim();
  if (main) needles.push({ needle: main, manufacturer, index });
  if (extra) needles.push({ needle: extra, manufacturer, index });
  return needles;
}

/** Шукає виробника в назві або описі. Довша назва має пріоритет. */
export function createManufacturerMatcher(manufacturers: readonly ManufacturerMark[]) {
  const needles = manufacturers.flatMap(needlesFor);
  const byNeedle = new Map<string, ManufacturerMark>();
  for (const item of needles) {
    const key = item.needle.toLowerCase();
    if (!byNeedle.has(key)) byNeedle.set(key, item.manufacturer);
  }

  if (needles.length === 0) {
    return (_title?: string | null, _description?: string | null): ManufacturerMark | null => null;
  }

  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${[...needles]
      .sort((a, b) => b.needle.length - a.needle.length || a.index - b.index)
      .map(({ needle }) => escapeRegExp(needle))
      .join("|")})(?![\\p{L}\\p{N}])`,
    "iu",
  );

  return (
    title?: string | null,
    description?: string | null,
  ): ManufacturerMark | null => {
    for (const source of [title, description]) {
      if (!source) continue;
      const match = pattern.exec(source);
      if (!match) continue;
      return byNeedle.get(match[0].toLowerCase()) ?? null;
    }
    return null;
  };
}
