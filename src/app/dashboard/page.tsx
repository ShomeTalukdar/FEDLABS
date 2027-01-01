import { redirect } from "next/navigation";
import { getOrCreateDefaultWorkspace } from "@/lib/local-founder";

export const dynamic = "force-dynamic";

export default async function DashboardIndexPage() {
  const { workspace } = await getOrCreateDefaultWorkspace();
  redirect(`/dashboard/${workspace.id}`);
}
