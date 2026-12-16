import { Skeleton } from "@/components/ui/skeleton";

export default function NewChampionshipLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Carregando formulário de campeonato"
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"
      role="status"
    >
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-12 w-80" />
      <Skeleton className="h-96 w-full" />
    </main>
  );
}
