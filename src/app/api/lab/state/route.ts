import { NextResponse } from "next/server";
import { fetchLabSnapshot } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await fetchLabSnapshot();
  return NextResponse.json(snapshot, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
