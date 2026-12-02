"use client";

import { BlockRender } from "@/components/builder/block-render";
import type { Block } from "@/lib/sites";
import { themeById, themeStyle } from "@/lib/themes";

/* A published consultation page, as visitors see it. */
export function PublicPage({ blocks, accent, theme }: { blocks: Block[]; accent: string; theme: string }) {
  return (
    <main className="op-page @container min-h-svh w-full bg-white" style={themeStyle(themeById(theme), accent)}>
      {blocks.map((block) => (
        <BlockRender key={block.id} block={block} />
      ))}
    </main>
  );
}
