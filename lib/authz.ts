/*
  Who may open what. Pure functions, so the rules are in one place and tested
  (tests/authz.test.ts). The server applies them in lib/site-access.ts.

  - Network admins (the Smiling Wolf team) may open every site, and only
    they may create sites for now (decision 7, Dec 2026). Clients get sites
    created for them until client accounts and site limits are enforced.
  - Other users may open the scheme sites WordPress lists for them.
  - Example sites with no WordPress site behind them hold no real data and
    are open to everyone signed in.
*/

export type Viewer = {
  uid: number;
  admin: boolean;
  /** Scheme sites (WordPress multisite paths) this viewer may open. */
  sites: readonly string[];
};

/** `wordpress` is the site's WordPress path, or undefined for a browser-only example. */
export function canOpenSite(viewer: Viewer, wordpress: string | undefined): boolean {
  if (wordpress === undefined) return true;
  if (viewer.admin) return true;
  return viewer.sites.includes(wordpress);
}

export function canCreateSites(viewer: Viewer): boolean {
  return viewer.admin && viewer.uid > 0;
}
