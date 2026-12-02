import { SecurePatchConsole } from "@/components/SecurePatchConsole";
import { fetchLabSnapshot } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export default async function SecurePage() {
  const initialState = await fetchLabSnapshot();
  return <SecurePatchConsole initialState={initialState} />;
}
