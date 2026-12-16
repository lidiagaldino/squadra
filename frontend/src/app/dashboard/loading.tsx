import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando seus campeonatos"
      className="min-h-screen bg-surface lg:grid lg:grid-cols-[256px_minmax(0,1fr)]"
      role="status"
    >
      <aside className="hidden min-h-screen flex-col gap-8 border-r border-outline-variant bg-surface-container-lowest p-4 lg:flex">
        <Skeleton className="h-10 w-32" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
        <Skeleton className="mt-auto h-12 w-full" />
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="flex min-h-16 items-center justify-between border-b border-outline-variant bg-surface-container-lowest px-4 py-2 lg:px-6">
          <Skeleton className="h-8 w-28 lg:hidden" />
          <Skeleton className="hidden h-5 w-56 lg:block" />
          <Skeleton className="h-11 w-11 rounded-full lg:h-11 lg:w-40" />
        </header>

        <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 py-6 pb-28 sm:px-6 lg:gap-8 lg:px-8 lg:py-8 lg:pb-8">
          <div className="space-y-3">
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-5 w-full max-w-xl" />
          </div>
          <section className="grid grid-cols-1 items-center gap-5 rounded-lg border border-outline-variant bg-surface-container-lowest p-4 sm:p-6 lg:grid-cols-[256px_minmax(0,1fr)] lg:gap-8 lg:p-8">
            <Skeleton className="h-44 w-full rounded-md" />
            <div className="flex flex-col gap-4">
              <Skeleton className="h-7 w-28 rounded-full" />
              <Skeleton className="h-8 w-full max-w-md" />
              <Skeleton className="h-5 w-full max-w-xl" />
              <Skeleton className="h-11 w-full max-w-64" />
            </div>
          </section>
          <div className="space-y-4">
            <Skeleton className="h-6 w-64 max-w-full" />
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
              <Skeleton className="h-36" />
              <Skeleton className="h-36" />
              <Skeleton className="h-36" />
            </div>
          </div>
        </main>
      </div>

      <div
        aria-hidden="true"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 gap-2 border-t border-outline-variant bg-surface-container-lowest px-2 py-3 lg:hidden"
      >
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    </div>
  );
}
