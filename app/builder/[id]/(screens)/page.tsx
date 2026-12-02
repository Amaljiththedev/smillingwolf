import { Editor } from "@/components/builder/editor";
import { domainTarget, getSiteDomain } from "@/lib/domain-store";
import { requireSite } from "@/lib/site-access";

export const instant = false;

export default async function SiteEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, site } = await requireSite(id, `/builder/${encodeURIComponent(id)}`);
  const own = await getSiteDomain(site.wordpress ?? site.id);

  return (
    <Editor
      site={site}
      session={{ email: session.email, name: session.name }}
      domain={{ domain: own?.domain ?? null, connected: own?.connected ?? false, checkedAt: own?.checkedAt ?? null, target: domainTarget() }}
    />
  );
}
