import { Week, weekMetadata } from "@/views/Week";


export async function generateMetadata({ params }: PageProps<"/en/league/[code]/round/[round]">) {
  const { code, round } = await params;
  return weekMetadata(code, round, "en");
}

export default async function Page({ params }: PageProps<"/en/league/[code]/round/[round]">) {
  const { code, round } = await params;
  return <Week code={code} round={round} lang="en" />;
}

// All data-dependent routes render per request, not on first-visit ISR.
export const dynamic = "force-dynamic";
