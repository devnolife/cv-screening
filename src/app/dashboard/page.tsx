import Dashboard from "@/components/dashboard";
import { getDashboardData } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const dashboard = await getDashboardData();

  return <Dashboard initialData={dashboard} />;
}
