import { Team, teamMetadata } from "@/views/Team";


export async function generateMetadata({ params }: PageProps<"/en/team/[slug]">) {
  return teamMetadata((await params).slug, "en");
}

export default async function Page({ params }: PageProps<"/en/team/[slug]">) {
  return <Team slug={(await params).slug} lang="en" />;
}

// All data-dependent routes render per request, not on first-visit ISR.
export const dynamic = "force-dynamic";
