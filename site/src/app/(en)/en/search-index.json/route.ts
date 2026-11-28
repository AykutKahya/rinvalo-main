import { withRuntimeSiteData } from "@/lib/runtime-site";
import { searchIndex } from "@/lib/search";

// Built once per deploy and fetched only when someone opens the search box.
export const dynamic = "force-dynamic";

function handleGET() {
  return Response.json(searchIndex("en"), { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=60" } });
}

export async function GET(...args: Parameters<typeof handleGET>) {
  return withRuntimeSiteData(() => handleGET(...args));
}
