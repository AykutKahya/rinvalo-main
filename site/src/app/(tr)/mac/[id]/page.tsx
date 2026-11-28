import { connection } from "next/server";
import { Match, matchMetadata } from "@/views/Match";

// Render at request time without prebuilding thousands of match pages.

export async function generateMetadata({ params }: PageProps<"/mac/[id]">) {
  await connection();
  return matchMetadata((await params).id, "tr");
}

export default async function Page({ params }: PageProps<"/mac/[id]">) {
  await connection();
  return <Match id={(await params).id} lang="tr" />;
}
