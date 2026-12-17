import { Skeleton } from "@/components/ui/skeleton";

export default function PermissionsLoading() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-12 w-3/4" />
      <Skeleton className="h-60 w-full" />
    </main>
  );
}
