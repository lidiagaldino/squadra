import { Skeleton } from "@/components/ui/skeleton";

export default function LoadingAthleteDetails() {
  return (
    <section
      aria-busy="true"
      aria-label="Carregando cadastro da atleta"
      className="mx-auto w-full max-w-5xl space-y-6"
    >
      <Skeleton className="h-6 w-44" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-48 w-full" />
      <span className="sr-only">Carregando cadastro da atleta…</span>
    </section>
  );
}
