import { Skeleton } from "@/components/ui/skeleton";

export default function InvitationLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Carregando detalhes do convite"
      className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8"
      role="status"
    >
      <Skeleton className="h-11 w-56" />
      <section className="space-y-5 rounded-md border border-outline-variant bg-surface-container-lowest p-4 sm:p-6">
        <div className="space-y-3 border-b border-outline-variant pb-5">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-9 w-72 max-w-full" />
          <Skeleton className="h-5 w-full max-w-xl" />
        </div>
        <Skeleton className="h-24 w-full" />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Skeleton className="h-11 w-full sm:w-44" />
          <Skeleton className="h-11 w-full sm:w-44" />
        </div>
      </section>
    </main>
  );
}
