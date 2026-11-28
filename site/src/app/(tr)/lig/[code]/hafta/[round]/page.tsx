import { Week, weekMetadata } from "@/views/Week";


export async function generateMetadata({ params }: PageProps<"/lig/[code]/hafta/[round]">) {
  const { code, round } = await params;
  return weekMetadata(code, round, "tr");
}

export default async function Page({ params }: PageProps<"/lig/[code]/hafta/[round]">) {
  const { code, round } = await params;
  return <Week code={code} round={round} lang="tr" />;
}

// All data-dependent routes render per request, not on first-visit ISR.
export const dynamic = "force-dynamic";
