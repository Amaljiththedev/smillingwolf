"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BlockRender } from "@/components/builder/block-render";
import { Aura } from "@/components/landing/aura";
import { parseSaved, useSavedRaw } from "@/lib/page-store";
import type { Site } from "@/lib/sites";
import { themeById, themeStyle } from "@/lib/themes";

/*
  A live, scaled-down view of the top of a site's page for the sites list: its
  real header and hero in its own theme and colours, like a screenshot that is
  never out of date. It follows the editor's saved draft for example sites.

  Kept light: it renders only once the card is on screen, only the first few
  blocks, and never the interactive map. It is inert (no focus, no clicks), so
  the whole card stays one link.
*/

/** The page is laid out at this desktop width, then scaled to fit the card. */
const PAGE_WIDTH = 1280;
const SKIP = new Set(["map"]);

export function SiteThumbnail({ site }: { site: Site }) {
  const raw = useSavedRaw(site.id);
  const saved = useMemo(() => parseSaved(raw), [raw]);
  /* Entrance animations off: a thumbnail shows the finished page, not blocks waiting to scroll into view. */
  const blocks = (saved?.blocks ?? site.blocks)
    .filter((block) => !SKIP.has(block.kind))
    .slice(0, 3)
    .map((block) => ({ ...block, props: { ...block.props, animation: "none" } }));
  const accent = saved?.accent ?? site.brand.accent;
  const theme = themeById(saved?.theme ?? site.theme);

  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const resize = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / PAGE_WIDTH));
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          seen.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    resize.observe(el);
    seen.observe(el);
    return () => {
      resize.disconnect();
      seen.disconnect();
    };
  }, []);

  if (blocks.length === 0) {
    /* Sites stored in WordPress do not carry their blocks in the list: show their name on their colour. */
    return (
      <Aura tone="dawn" className="flex aspect-[16/10] items-end rounded-[1.35rem] p-5">
        <span className="font-serif text-[1.8rem] leading-none tracking-[-0.035em] text-ink">{site.name}</span>
      </Aura>
    );
  }

  return (
    <div
      ref={frame}
      aria-hidden="true"
      inert
      className="pointer-events-none relative aspect-[16/10] overflow-hidden rounded-[1.35rem] bg-white"
      style={{ backgroundColor: theme.colors.page }}
    >
      {visible && scale > 0 && (
        /* Outer layer: a gentle zoom when the card is hovered. Inner layer: the page at desktop width, scaled to fit. */
        <div className="absolute inset-0 origin-top transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]">
          <div
            className="op-page @container absolute left-0 top-0 origin-top-left"
            style={{ ...themeStyle(theme, accent), width: PAGE_WIDTH, transform: `scale(${scale})` }}
          >
            {blocks.map((block) => (
              <BlockRender key={block.id} block={block} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
