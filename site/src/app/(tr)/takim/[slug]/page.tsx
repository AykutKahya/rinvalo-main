import { Team, teamMetadata } from "@/views/Team";


export async function generateMetadata({ params }: PageProps<"/takim/[slug]">) {
  return teamMetadata((await params).slug, "tr");
}

export default async function Page({ params }: PageProps<"/takim/[slug]">) {
  return <Team slug={(await params).slug} lang="tr" />;
}

// All data-dependent routes render per request, not on first-visit ISR.
export const dynamic = "force-dynamic";
