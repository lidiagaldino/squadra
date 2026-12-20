import { Skeleton } from "@/components/ui/skeleton";

export default function LoadingAthletes() {
  return (
    <section
      aria-busy="true"
      aria-label="Carregando atletas"
      className="mx-auto w-full max-w-5xl space-y-6"
    >
      <Skeleton className="h-6 w-44" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-20 w-full" />
      <span className="sr-only">Carregando atletas…</span>
    </section>
  );
}
