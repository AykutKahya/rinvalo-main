import { connection } from "next/server";
import { Match, matchMetadata } from "@/views/Match";

// Render at request time without prebuilding match pages.

export async function generateMetadata({ params }: PageProps<"/en/match/[id]">) {
  await connection();
  return matchMetadata((await params).id, "en");
}

export default async function Page({ params }: PageProps<"/en/match/[id]">) {
  await connection();
  return <Match id={(await params).id} lang="en" />;
}
