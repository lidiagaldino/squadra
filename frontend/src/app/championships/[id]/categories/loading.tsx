import { Skeleton } from "@/components/ui/skeleton";

export default function CategoriesLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Carregando categorias"
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"
    >
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-12 w-full" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
      <span className="sr-only" role="status">
        Carregando categorias…
      </span>
    </main>
  );
}
