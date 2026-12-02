"use client";

import { useState, useSyncExternalStore } from "react";

/*
  Drafts: what someone has typed into a form is kept in this browser until it
  is saved or discarded, so closing a dialog, reloading, or losing the
  connection never loses it.

  - Only plain text and choices are stored. Password fields never go through
    this hook.
  - Drafts live in localStorage under "openplan:draft:<form>", expire after
    seven days, and are all removed when someone logs out (clearAllDrafts),
    so the next person on a shared computer does not see them.
  - Reading uses useSyncExternalStore, so the server render and the first
    browser render agree and the draft appears straight after.
*/

const PREFIX = "openplan:draft:";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const EVENT = "openplan:draft";

export type DraftValues = Record<string, string | boolean>;
type Stored = { v: 1; savedAt: number; values: DraftValues };

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

function parse<T extends DraftValues>(raw: string | null, initial: T): { values: T; savedAt: number } | null {
  if (!raw) return null;
  try {
    const stored = JSON.parse(raw) as Stored;
    if (stored?.v !== 1 || typeof stored.savedAt !== "number" || Date.now() - stored.savedAt > MAX_AGE) return null;
    /* Only keys the form still has, with the type it expects. */
    const values = { ...initial };
    for (const key of Object.keys(initial) as (keyof T)[]) {
      const value = stored.values?.[key as string];
      if (typeof value === typeof initial[key]) values[key] = value as T[keyof T];
    }
    return { values, savedAt: stored.savedAt };
  } catch {
    return null;
  }
}

function write(key: string, values: DraftValues | null) {
  try {
    if (values) window.localStorage.setItem(PREFIX + key, JSON.stringify({ v: 1, savedAt: Date.now(), values } satisfies Stored));
    else window.localStorage.removeItem(PREFIX + key);
  } catch {
    /* Storage full or blocked (private browsing): the form still works, the draft just is not kept. */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

const same = (a: DraftValues, b: DraftValues) => Object.keys(a).every((key) => a[key] === b[key]);

export type Draft<T extends DraftValues> = {
  values: T;
  set: <K extends keyof T>(field: K, value: T[K]) => void;
  /** Several fields at once (for example a plan change that also sets the site limit). */
  patch: (changes: Partial<T>) => void;
  /** A draft from an earlier visit was put back into the form. */
  restored: boolean;
  /** When the kept draft was last written, or null when nothing is kept. */
  savedAt: number | null;
  /** Throw the draft away and go back to the starting values. */
  discard: () => void;
  /** Call after a successful save. */
  clear: () => void;
};

/**
 * Keeps a form's values as a draft in this browser.
 * `key` names the form and, where it matters, the thing being edited ("client:client-42").
 * `initial` is what the form starts with; a draft identical to it is not kept.
 */
export function useFormDraft<T extends DraftValues>(key: string, initial: T): Draft<T> {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const [edits, setEdits] = useState<T | null>(null);
  const stored = parse(raw, initial);
  const values = edits ?? stored?.values ?? initial;

  function update(next: T) {
    setEdits(next);
    write(key, same(next, initial) ? null : next);
  }

  return {
    values,
    set: (field, value) => update({ ...values, [field]: value }),
    patch: (changes) => update({ ...values, ...changes }),
    restored: edits === null && stored !== null,
    savedAt: stored?.savedAt ?? null,
    discard: () => {
      setEdits(initial);
      write(key, null);
    },
    clear: () => write(key, null),
  };
}

/** Removes every form draft in this browser. Called when someone logs out. */
export function clearAllDrafts(): void {
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const name = window.localStorage.key(i);
      if (name?.startsWith(PREFIX)) window.localStorage.removeItem(name);
    }
  } catch {
    /* Nothing to clear. */
  }
}
