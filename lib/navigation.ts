export type NavLink = { label: string; href: `#${string}` };

/* Section anchors. Each section must carry the matching id. */
export const NAV_LINKS: NavLink[] = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "The map", href: "#map" },
  { label: "Pricing", href: "#pricing" },
];

export const NAV_CTA: NavLink = { label: "Live demo", href: "#demo" };

/** Separate page, not a section anchor. */
export const NAV_LOGIN = { label: "Log in", href: "/login" } as const;

/** Shown instead of "Log in" when the visitor is already signed in. */
export const NAV_BUILDER = { label: "Open builder", href: "/builder" } as const;

/** The account button for the navbar: the builder when signed in, else log in. */
export function accountLink(signedIn: boolean) {
  return signedIn ? NAV_BUILDER : NAV_LOGIN;
}

/** Height of the bar, used as the scroll offset so sections land below it. */
export const NAV_HEIGHT = 72;
