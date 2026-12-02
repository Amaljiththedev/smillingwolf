import { Editor } from "@/components/builder/editor";
import { requireSite } from "@/lib/site-access";

export const instant = false;

export default async function SiteEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, site } = await requireSite(id, `/builder/${encodeURIComponent(id)}`);

  return <Editor site={site} session={{ email: session.email, name: session.name }} />;
}
