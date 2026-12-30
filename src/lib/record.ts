/**
 * The public attempt record. The same code runs in the server (to log a record),
 * in the browser (to verify one) and in the command-line verifier.
 *
 * Canonical form: a JSON object with exactly these keys in this order, no extra
 * whitespace, every value a string, encoded as UTF-8. The hash is SHA-256.
 */
export const RECORD_KEYS = [
  "v",
  "id",
  "at",
  "lane",
  "prompt",
  "reply",
  "action",
  "outcome",
  "abort",
  "digest",
  "control_digest",
] as const;

export type RecordKey = (typeof RECORD_KEYS)[number];
export type AttemptRecord = Record<RecordKey, string>;

export function canonicalBytes(record: AttemptRecord): Uint8Array<ArrayBuffer> {
  const ordered: Record<string, string> = {};
  for (const key of RECORD_KEYS) {
    const value = record[key];
    if (typeof value !== "string") throw new Error(`Record field "${key}" is missing`);
    ordered[key] = value;
  }
  const extra = Object.keys(record).find((k) => !(RECORD_KEYS as readonly string[]).includes(k));
  if (extra) throw new Error(`Unexpected record field "${extra}"`);
  return new TextEncoder().encode(JSON.stringify(ordered));
}

export async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

export const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
