import { PageHeader } from "@/components/ui/primitives";
import { BreakZone } from "@/components/games/break-zone";

export const metadata = { title: "Break zone" };

export default function GamesPage() {
  return (
    <>
      <PageHeader title="🧩 Break zone" description="Tasks ke beech chhota sa break. Puzzle solve karo, dimaag fresh karo." />
      <BreakZone />
    </>
  );
}
