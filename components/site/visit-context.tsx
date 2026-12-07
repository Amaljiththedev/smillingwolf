"use client";

import { createContext, useContext } from "react";
import type { PublicComment } from "@/lib/consultation";

/* The published consultation a block is on, so interactive blocks know where to send answers. Null in the editor. */
const VisitContext = createContext<string | null>(null);

export const VisitProvider = VisitContext.Provider;

export function useVisitSite(): string | null {
  return useContext(VisitContext);
}

/* Comments a moderator approved, loaded with the published page. Empty in the editor. */
const PublicCommentsContext = createContext<PublicComment[]>([]);

export const PublicCommentsProvider = PublicCommentsContext.Provider;

export function usePublicComments(): PublicComment[] {
  return useContext(PublicCommentsContext);
}

/** Sends a visitor's answer, comment or reaction. Returns null when saved, or the reason it was not. */
export async function sendVisit(site: string, kind: "response" | "comment" | "reaction", body: Record<string, unknown>): Promise<string | null> {
  try {
    const response = await fetch(`/api/visit/${encodeURIComponent(site)}/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    return data?.error ?? "That could not be saved. Try again.";
  } catch {
    return "You seem to be offline. Try again when you are connected.";
  }
}
