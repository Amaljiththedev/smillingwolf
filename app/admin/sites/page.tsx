import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { getSession } from "@/lib/auth";
import { listClients, adminUsesExampleData } from "@/lib/admin/store";
import { SCREEN } from "@/lib/layout";
import { listSites } from "@/lib/site-directory";

export const instant = false;

/* Every consultation site, which client it belongs to, and whether it is live. */
export default async function AdminSites() {
  const example = await adminUsesExampleData();
  const session = await getSession();
  if (!session?.admin) notFound();
  const [{ sites, error }, clients] = await Promise.all([listSites(session), listClients()]);
  const owner = new Map<string, { id: string; name: string }>();
  for (const client of clients) for (const slug of client.sites) owner.set(slug, { id: client.id, name: client.name });
  const live = sites.filter((site) => site.status === "live").length;

  return (
    <main className={SCREEN}>
      <PageHeader
        label="Smiling Wolf admin"
        title="Sites"
        sub={`${sites.length} consultation ${sites.length === 1 ? "site" : "sites"}, ${live} live. Open one to edit its page or read its results.`}
        example={example}
      />
      {error && (
        <p role="alert" className="mt-6 rounded-xl bg-coral/25 px-4 py-3 text-[0.9rem] text-ink">
          {error}
        </p>
      )}

      <div className="mt-10 overflow-x-auto rounded-[1.5rem] bg-paper">
        <table className="w-full min-w-[50rem] border-collapse text-[0.9rem]">
          <thead>
            <tr className="text-left text-[0.8rem] text-ink/55">
              <th className="px-5 py-4 font-normal">Site</th>
              <th className="px-3 py-4 font-normal">Client</th>
              <th className="px-3 py-4 font-normal">Status</th>
              <th className="px-3 py-4 font-normal">Last edited</th>
              <th className="px-5 py-4 text-right font-normal"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {sites.map((site) => {
              const client = owner.get(site.wordpress ?? site.id) ?? owner.get(site.id);
              return (
                <tr key={site.id} className="border-t border-ink/[0.07] hover:bg-white/70">
                  <td className="px-5 py-3.5">
                    <span className="block font-medium text-ink">{site.name}</span>
                    <span className="block text-[0.8rem] text-ink/50">{site.domain}</span>
                  </td>
                  <td className="px-3 py-3.5">
                    {client ? (
                      <Link href={`/admin/clients/${client.id}`} className="text-ink hover:underline">
                        {client.name}
                      </Link>
                    ) : (
                      <span className="text-ink/45">No client yet</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5">
                    <span className={site.status === "live" ? "rounded-lg bg-ink px-2 py-0.5 text-[0.75rem] text-white" : "rounded-lg bg-white px-2 py-0.5 text-[0.75rem] text-ink/60"}>
                      {site.status === "live" ? "Live" : "Draft"}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-ink/70">{site.updatedAt}</td>
                  <td className="px-5 py-3.5 text-right">
                    <Link href={`/builder/${site.id}`} className="inline-flex h-9 items-center gap-1 rounded-xl bg-white px-3 text-[0.82rem] text-ink hover:bg-[#ece6e1]">
                      Open in builder
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {sites.length === 0 && <p className="border-t border-ink/[0.07] px-5 py-10 text-center text-ink/50">No consultation sites yet.</p>}
      </div>
    </main>
  );
}
