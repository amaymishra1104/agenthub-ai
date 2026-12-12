import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardShell, type ShellAgent } from "@/components/dashboard-shell";
import { logger } from "@/lib/logger";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: projects, error } = await supabase
    .from("projects")
    .select("id, name")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("Error fetching workspace agents for sidebar", error);
  }

  const agents: ShellAgent[] = projects ?? [];
  const userEmail = user.email || "User";

  return (
    <DashboardShell userEmail={userEmail} agents={agents}>
      {children}
    </DashboardShell>
  );
}
