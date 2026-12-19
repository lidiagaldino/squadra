import { Skeleton } from "@/components/ui/skeleton";

export default function TeamsLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Carregando equipes"
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"
    >
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-12 w-full" />
      <div className="space-y-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
      <span className="sr-only" role="status">
        Carregando equipes…
      </span>
    </main>
  );
}
