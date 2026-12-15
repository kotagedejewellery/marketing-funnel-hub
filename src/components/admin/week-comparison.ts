const numberFormat = new Intl.NumberFormat("id-ID");
const percentFormat = new Intl.NumberFormat("id-ID", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** Below this many, a percentage change says more about the base than the week. */
const smallBase = 20;

/** Compares a total with the previous period of the same length, in words. */
export function comparePeriods(
  current: number,
  previous: number,
  previousLabel: string,
) {
  if (!current && !previous) return "Belum ada data";
  if (current === previous) return `Sama dengan ${previousLabel}`;
  const direction = current > previous ? "Naik" : "Turun";
  if (previous < smallBase)
    return `${direction} dari ${numberFormat.format(previous)} pada ${previousLabel}`;
  const change = Math.abs(current - previous) / previous;
  return `${direction} ${percentFormat.format(change)} dari ${previousLabel}`;
}

/** Compares this week with the previous one in words, never with a glyph. */
export function compareWeeks(current: number, previous: number) {
  return comparePeriods(current, previous, "7 hari sebelumnya");
}
