import { Skeleton } from "@/components/ui/skeleton";

export default function ChampionshipDetailsLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Carregando detalhes do campeonato"
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"
      role="status"
    >
      <Skeleton className="h-6 w-56" />
      <Skeleton className="h-12 w-80 max-w-full" />
      <Skeleton className="h-72 w-full" />
    </main>
  );
}
