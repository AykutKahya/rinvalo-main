import { League, leagueMetadata } from "@/views/League";


export async function generateMetadata({ params }: PageProps<"/en/league/[code]">) {
  return leagueMetadata((await params).code, "en");
}

export default async function Page({ params }: PageProps<"/en/league/[code]">) {
  return <League code={(await params).code} lang="en" />;
}

// All data-dependent routes render per request, not on first-visit ISR.
export const dynamic = "force-dynamic";
