"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A list of strings kept in localStorage, shared by every component that reads the same key and kept in sync
 * across tabs. The server (and the first client render) sees an empty list, so hydration always matches.
 */

const listeners = new Map<string, Set<() => void>>();
const EMPTY = "[]";

function readRaw(key: string): string {
  try {
    return localStorage.getItem(key) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

const cache = new Map<string, { raw: string; list: string[] }>();

function parse(key: string, raw: string): string[] {
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.list;
  let list: string[] = [];
  try {
    const v = JSON.parse(raw);
    if (Array.isArray(v)) list = v.filter((s): s is string => typeof s === "string").slice(0, 1000);
  } catch {}
  cache.set(key, { raw, list });
  return list;
}

const SERVER: string[] = [];

export function readStoredList(key: string): string[] {
  return parse(key, readRaw(key));
}

export function writeStoredList(key: string, list: Iterable<string> | null) {
  try {
    if (list === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify([...list]));
  } catch {
    // Private mode or full storage: nothing to keep.
  }
  listeners.get(key)?.forEach((l) => l());
}

export function useStoredList(key: string): [string[], (list: Iterable<string> | null) => void] {
  const subscribe = useCallback(
    (cb: () => void) => {
      const set = listeners.get(key) ?? new Set();
      set.add(cb);
      listeners.set(key, set);
      const onStorage = (e: StorageEvent) => e.key === key && cb();
      window.addEventListener("storage", onStorage);
      return () => {
        set.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },
    [key],
  );
  const list = useSyncExternalStore(
    subscribe,
    () => readStoredList(key),
    () => SERVER,
  );
  const set = useCallback((l: Iterable<string> | null) => writeStoredList(key, l), [key]);
  return [list, set];
}
