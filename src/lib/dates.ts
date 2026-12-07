// Post dates are calendar days, not instants. They are stored as UTC midnight and
// always formatted in UTC, so a post dated December 4 reads December 4 for every
// reader and build machine regardless of time zone.

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Normalizes a frontmatter date to UTC midnight. Accepts a `Date` that YAML
 * produced from an unquoted `YYYY-MM-DD` (already UTC midnight) or a
 * `YYYY-MM-DD` string. Returns `undefined` for anything else — timestamps with a
 * time of day, other formats, and impossible days like `"2026-02-30"`.
 */
export function parseCalendarDate(value: Date | string): Date | undefined {
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return undefined;
        const midnight = Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
        return value.getTime() === midnight ? value : undefined;
    }

    const match = DATE_ONLY.exec(value.trim());
    if (!match) return undefined;
    const [, year, month, day] = match.map(Number);
    if (year === undefined || month === undefined || day === undefined) return undefined;
    const date = new Date(Date.UTC(year, month - 1, day));
    // Date.UTC rolls overflow into the next month; a round trip catches it.
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
        ? date
        : undefined;
}

const LONG = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
const MONTH_YEAR = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "short" });

/** `December 4, 2026` */
export function formatLongDate(date: Date): string {
    return LONG.format(date);
}

/** `Dec 2026` */
export function formatMonthYear(date: Date): string {
    return MONTH_YEAR.format(date);
}

/** `2026-12-04`, for `<time datetime>`. */
export function isoDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}
