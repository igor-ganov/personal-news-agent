import { markRead } from "@pna/core";
import type { KeyValueStore } from "@pna/storage";

/**
 * ED-9: what this device has read in the feed, kept on the device only. A
 * reading aid, not data to keep: a second device starts unread.
 */
const KEY = "pna.feed.read.v1";

let log: readonly string[] = [];
let store: KeyValueStore | undefined;
const listeners = new Set<() => void>();

const parse = (raw: string | null): readonly string[] => {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((one): one is string => typeof one === "string") : [];
  } catch {
    return [];
  }
};

/** Reads the log once at start; a damaged one starts empty. */
export const loadReading = async (kv: KeyValueStore): Promise<void> => {
  store = kv;
  log = parse(await kv.get(KEY).catch(() => null));
};

export const readIds = (): readonly string[] => log;

/** Marks an item read now and tells whoever shows progress. */
export const markItemRead = (id: string): void => {
  if (log.at(-1) === id) return;
  log = markRead(log, id);
  void store?.set(KEY, JSON.stringify(log)).catch(() => undefined);
  listeners.forEach((listener) => listener());
};

export const onReading = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
