import { League, leagueMetadata } from "@/views/League";


export async function generateMetadata({ params }: PageProps<"/lig/[code]">) {
  return leagueMetadata((await params).code, "tr");
}

export default async function Page({ params }: PageProps<"/lig/[code]">) {
  return <League code={(await params).code} lang="tr" />;
}

// All data-dependent routes render per request, not on first-visit ISR.
export const dynamic = "force-dynamic";
