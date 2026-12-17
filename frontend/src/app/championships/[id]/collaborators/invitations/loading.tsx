import { Skeleton } from "@/components/ui/skeleton";

export default function SentInvitationsLoading() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-8">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-12 w-3/4" />
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-36 w-full" />
    </main>
  );
}
