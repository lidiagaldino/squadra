import { ArrowLeft, CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { SentInvitationsList } from "@/features/collaboration/components/sent-invitations-list";
import { fetchSentChampionshipInvitationPage } from "@/features/collaboration/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cursor?: string }>;
};

function InvitationError({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>Não foi possível carregar os convites</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export default async function SentInvitationsPage({
  params,
  searchParams,
}: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable")
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <InvitationError message="Tente novamente em instantes." />
      </main>
    );
  const [{ id }, query] = await Promise.all([params, searchParams]);
  try {
    const championship = await fetchChampionshipDetails(id);
    if (championship.membershipRole !== "OWNER") {
      return (
        <AuthenticatedShell
          pageTitle="Convites enviados"
          profile={access.profile}
        >
          <div className="mx-auto max-w-2xl">
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Gestão exclusiva da proprietária</AlertTitle>
              <AlertDescription>
                Somente a proprietária pode consultar convites enviados.
              </AlertDescription>
            </Alert>
          </div>
        </AuthenticatedShell>
      );
    }
    const page = await fetchSentChampionshipInvitationPage(
      id,
      query.cursor,
      20,
    );
    const base = `/championships/${encodeURIComponent(id)}/collaborators`;
    return (
      <AuthenticatedShell
        pageTitle="Convites enviados"
        profile={access.profile}
      >
        <div className="mx-auto w-full max-w-6xl space-y-6">
          <Link
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={base}
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
            Voltar para organizadoras
          </Link>
          <header className="space-y-2">
            <p className="font-mono text-xs tracking-wide text-on-surface-variant">
              {championship.name}
            </p>
            <h1 className="font-heading text-3xl font-bold text-on-surface sm:text-4xl">
              Convites pendentes e histórico
            </h1>
            <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
              Acompanhe convites enviados. UUIDs identificam contas sem expor
              dados de perfil.
            </p>
          </header>
          <SentInvitationsList championshipId={id} items={page.items} />
          {page.nextCursor ? (
            <div className="flex justify-center border-t border-border pt-4">
              <Link
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={`${base}/invitations?cursor=${encodeURIComponent(page.nextCursor)}`}
              >
                Carregar mais convites
              </Link>
            </div>
          ) : null}
        </div>
      </AuthenticatedShell>
    );
  } catch (error) {
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "unauthenticated"
    )
      redirect("/login");
    if (error instanceof ChampionshipApiError && error.kind === "not-found")
      notFound();
    return (
      <AuthenticatedShell
        pageTitle="Convites enviados"
        profile={access.profile}
      >
        <div className="mx-auto max-w-2xl space-y-4">
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
            href={`/championships/${id}/collaborators`}
          >
            Voltar para organizadoras
          </Link>
          <InvitationError
            message={
              error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Somente a proprietária pode consultar convites enviados."
                : "Tente novamente em instantes."
            }
          />
        </div>
      </AuthenticatedShell>
    );
  }
}
