import { VictimConsole } from "@/components/VictimConsole";
import { fetchLabSnapshot } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export default async function VictimHomePage() {
  const initialState = await fetchLabSnapshot();
  return <VictimConsole initialState={initialState} />;
}
