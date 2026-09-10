export function getQuantity(quantity: number): string {
  const compare = 10;  
  return quantity > compare ? `${compare}+` : `${quantity}`;
}

export function extractProductBrand(title: string): string | null {
  const words = title.split(/\s+/);

  if (words.length >= 2) {
    const first = words[0];
    const second = words[1];
    if (/\d/.test(first) && /[A-Z]/.test(first) && /^[A-Z][a-z]{2,}/.test(second)) {
      return second;
    }
  }

  const brandWords: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const nextWord = words[i + 1] ?? "";
    if (/^[A-Z][A-Z+.\-/]{2,}$/.test(word)) {
      if (/^\(/.test(nextWord)) continue;
      if (brandWords.length > 0 && word.length <= 4 && /^\d/.test(nextWord)) break;
      brandWords.push(word);
    } else if (brandWords.length > 0) {
      break;
    }
  }

  return brandWords.length > 0 ? brandWords.join(" ") : null;
}

function stripDescriptionMarkup(description: string): string {
  return description
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\u00a0/g, " ")
    .trim();
}

function splitSpecLine(
  line: string,
): { label: string; value: string } | null {
  const tab = line.match(/^(.+?)\t+(.+)$/);
  if (tab) {
    return { label: tab[1].trim(), value: tab[2].trim() };
  }

  const colon = line.match(/^([^:]{1,80})\s*:\s*(.+)$/);
  if (colon) {
    return { label: colon[1].trim(), value: colon[2].trim() };
  }

  const spaces = line.match(/^(.+?)\s{2,}(.+)$/);
  if (spaces) {
    return { label: spaces[1].trim(), value: spaces[2].trim() };
  }

  return null;
}

export function parseDescriptionRows(
  description: string,
): { label: string; value: string }[] {
  const lines = stripDescriptionMarkup(description)
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+$/, ""));

  const rows: { label: string; value: string }[] = [];
  let pendingLabel: string | null = null;

  for (const line of lines) {
    if (!line.trim() && !line.includes("\t")) continue;

    if (pendingLabel) {
      const value = line.trim();
      if (value) {
        rows.push({ label: pendingLabel, value });
        pendingLabel = null;
        continue;
      }
    }

    const split = splitSpecLine(line);
    if (split) {
      rows.push(split);
      pendingLabel = null;
      continue;
    }

    const labelOnlyTab = line.match(/^(.+?)\t+\s*$/);
    if (labelOnlyTab) {
      pendingLabel = labelOnlyTab[1].trim();
    }
  }

  return rows;
}

export function normalizeCrossCodes(
  crossCode: string | null | undefined,
): { name: string; code: string }[] {
  if (!crossCode) return [];

  return crossCode
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [name, ...rest] = item.split(":");
      return {
        name: name?.trim() ?? "",
        code: rest.join(":").trim(),
      };
    })
    .filter((item) => item.name || item.code);
}
