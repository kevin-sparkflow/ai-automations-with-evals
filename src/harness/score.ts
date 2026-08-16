/**
 * Field-level scoring for the eval harness. An automation's `expected` label
 * (from a dataset case) is flattened into leaf paths (nested objects/arrays
 * become paths like `line_items[0].amount`); each leaf is compared against
 * the corresponding value in the automation's actual output, after applying
 * a type-appropriate normalizer so formatting differences that don't change
 * meaning (date format, currency casing, number precision, string
 * whitespace/case) don't count as mismatches.
 *
 * Only fields present in `expected` are scored — this is what lets
 * lead-intake leave its generative `summary` field unmeasured by simply
 * omitting it from `expected`.
 */

export interface FieldResult {
	path: string;
	correct: boolean;
}

export interface CaseScore {
	fields: FieldResult[];
	allCorrect: boolean;
}

/** Normalizes a date-like value to `YYYY-MM-DD`, falling back to the trimmed
 * original when it can't be parsed.
 *
 * Non-ISO formats (e.g. "March 14, 2026") are parsed by `Date` in the
 * *local* time zone, per spec. Reading the result back out through
 * `toISOString()` re-interprets it in UTC, which silently shifts the date
 * by a day for any non-UTC positive offset (e.g. Asia/Tokyo). To stay
 * timezone-safe, the calendar date is instead read back using local
 * getters (consistent with how it was parsed) and re-anchored to UTC
 * midnight before formatting, so the result never depends on the host's
 * time zone. */
export function normalizeDate(value: unknown): string {
	if (typeof value !== "string") {
		return String(value);
	}
	const trimmed = value.trim();
	if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
		return trimmed;
	}
	const parsed = new Date(trimmed);
	if (!Number.isNaN(parsed.getTime())) {
		const utcMidnight = new Date(
			Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()),
		);
		return utcMidnight.toISOString().slice(0, 10);
	}
	return trimmed;
}

/** Rounds a numeric value to 2 decimal places for exact comparison. */
export function normalizeNumber(value: unknown): number {
	const num = typeof value === "number" ? value : Number(value);
	if (Number.isNaN(num)) {
		return Number.NaN;
	}
	return Math.round(num * 100) / 100;
}

/** Casefolds, trims, and collapses internal whitespace runs to a single space. */
export function normalizeString(value: unknown): string {
	if (typeof value !== "string") {
		return String(value);
	}
	return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Uppercases and trims a currency code. */
export function normalizeCurrency(value: unknown): string {
	if (typeof value !== "string") {
		return String(value);
	}
	return value.trim().toUpperCase();
}

/** Collapses array indices in a leaf path so all elements of a repeated
 * field group under one report row, e.g. `line_items[3].amount` becomes
 * `line_items[].amount`. */
export function generalizePath(path: string): string {
	return path.replace(/\[\d+\]/g, "[]");
}

function lastKey(path: string): string {
	const withoutIndices = path.replace(/\[\d+\]/g, "");
	const segments = withoutIndices.split(".").filter(Boolean);
	return segments.at(-1) ?? path;
}

function normalizeForPath(path: string, value: unknown): unknown {
	if (value === null || value === undefined) {
		return value;
	}
	const key = lastKey(path);
	if (key === "date") {
		return normalizeDate(value);
	}
	if (key === "currency") {
		return normalizeCurrency(value);
	}
	if (typeof value === "number") {
		return normalizeNumber(value);
	}
	if (typeof value === "string") {
		return normalizeString(value);
	}
	return value;
}

function compareLeaf(
	path: string,
	expectedValue: unknown,
	actualValue: unknown,
): boolean {
	if (expectedValue === null) {
		return actualValue === null;
	}
	if (actualValue === undefined) {
		return false;
	}
	return (
		normalizeForPath(path, expectedValue) ===
		normalizeForPath(path, actualValue)
	);
}

function segmentsOf(path: string): string[] {
	return path.match(/[^.[\]]+/g) ?? [];
}

function getAtPath(obj: unknown, path: string): unknown {
	if (path === "") {
		return obj;
	}
	let current: unknown = obj;
	for (const segment of segmentsOf(path)) {
		if (current === null || current === undefined) {
			return undefined;
		}
		const key = /^\d+$/.test(segment) ? Number(segment) : segment;
		current = (current as Record<string | number, unknown>)[key];
	}
	return current;
}

interface Leaf {
	path: string;
	value: unknown;
}

function collect(
	value: unknown,
	prefix: string,
	leaves: Leaf[],
	arrayPaths: string[],
): void {
	if (Array.isArray(value)) {
		arrayPaths.push(prefix);
		value.forEach((item, index) => {
			collect(item, `${prefix}[${index}]`, leaves, arrayPaths);
		});
		return;
	}
	if (value !== null && typeof value === "object") {
		for (const [key, child] of Object.entries(value)) {
			collect(child, prefix ? `${prefix}.${key}` : key, leaves, arrayPaths);
		}
		return;
	}
	leaves.push({ path: prefix, value });
}

/**
 * Scores one case's automation output against its expected label. Every
 * leaf field present in `expected` becomes one scored row; leaves under an
 * array whose length doesn't match `expected`'s all score as incorrect
 * (a length mismatch signals the model dropped or hallucinated an element,
 * which should fail the whole array, not just the missing/extra slot).
 */
export function scoreCase(expected: unknown, actual: unknown): CaseScore {
	const leaves: Leaf[] = [];
	const arrayPaths: string[] = [];
	collect(expected, "", leaves, arrayPaths);

	const mismatchedArrayPrefixes = arrayPaths.filter((arrayPath) => {
		const expectedArray = getAtPath(expected, arrayPath);
		const actualArray = getAtPath(actual, arrayPath);
		const expectedLength = Array.isArray(expectedArray)
			? expectedArray.length
			: 0;
		const actualLength = Array.isArray(actualArray) ? actualArray.length : -1;
		return expectedLength !== actualLength;
	});

	const fields: FieldResult[] = leaves.map(({ path, value }) => {
		const underMismatchedArray = mismatchedArrayPrefixes.some((arrayPath) =>
			path.startsWith(`${arrayPath}[`),
		);
		if (underMismatchedArray) {
			return { path, correct: false };
		}
		const actualValue = getAtPath(actual, path);
		return { path, correct: compareLeaf(path, value, actualValue) };
	});

	return { fields, allCorrect: fields.every((field) => field.correct) };
}
