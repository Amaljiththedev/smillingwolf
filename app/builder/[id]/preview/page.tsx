import { PagePreview } from "@/components/builder/page-preview";
import { isDevice } from "@/lib/devices";
import { requireSite } from "@/lib/site-access";

export const instant = false;

export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ device?: string }>;
}) {
  const { id } = await params;
  const { site } = await requireSite(id, `/builder/${encodeURIComponent(id)}/preview`);


  const { device } = await searchParams;
  return <PagePreview site={site} initialDevice={isDevice(device) ? device : "desktop"} />;
}
