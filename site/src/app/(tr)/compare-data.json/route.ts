import { withRuntimeSiteData } from "@/lib/runtime-site";
import { compareData } from "@/lib/compare";

// Built once per deploy; the comparison page loads it in the browser.
export const dynamic = "force-dynamic";

function handleGET() {
  return Response.json(compareData(), { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=60" } });
}

export async function GET(...args: Parameters<typeof handleGET>) {
  return withRuntimeSiteData(() => handleGET(...args));
}
