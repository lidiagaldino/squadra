import { CircleAlert } from "lucide-react";
import { redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { ChampionshipList } from "@/features/championships/components/championship-list";
import {
  ChampionshipApiError,
  fetchChampionshipPage,
} from "@/features/championships/server/api";
import type { ChampionshipListResult } from "@/features/championships/types";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import { fetchReceivedInvitationPage } from "@/features/invitations/server/api";
import type { InvitationListResult } from "@/features/invitations/types";

export default async function DashboardPage() {
  const result = await getAdminAccess();

  if (result.kind === "unauthenticated") {
    redirect("/login");
  }

  if (result.kind === "unavailable") {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <section className="w-full max-w-xl space-y-5 rounded-lg border border-outline-variant bg-surface-container-lowest p-6 sm:p-8">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Área da organizadora
            </p>
            <h1 className="font-heading text-2xl leading-[30px] font-bold text-on-surface">
              Não foi possível carregar sua conta
            </h1>
          </div>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>O serviço está temporariamente indisponível</AlertTitle>
            <AlertDescription>
              Sua sessão continua protegida. Tente carregar esta página
              novamente ou saia da conta.
            </AlertDescription>
          </Alert>
          <div className="flex flex-col gap-3 sm:flex-row">
            <a className={buttonVariants()} href="/dashboard">
              Tentar novamente
            </a>
            <a
              className={buttonVariants({ variant: "outline" })}
              href="/auth/logout"
            >
              Sair da conta
            </a>
          </div>
        </section>
      </main>
    );
  }

  let initialResult: ChampionshipListResult;
  let invitationsResult: InvitationListResult;
  const [championships, invitations] = await Promise.allSettled([
    fetchChampionshipPage(),
    fetchReceivedInvitationPage(),
  ]);
  if (championships.status === "fulfilled") {
    initialResult = { kind: "loaded", page: championships.value };
  } else {
    const error = championships.reason;
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "unauthenticated"
    ) {
      redirect("/login");
    }
    initialResult = {
      kind:
        error instanceof ChampionshipApiError && error.kind === "not-found"
          ? "not-found"
          : "unavailable",
    };
  }

  if (invitations.status === "fulfilled") {
    invitationsResult = { kind: "loaded", page: invitations.value };
  } else if (
    invitations.reason instanceof ChampionshipApiError &&
    invitations.reason.kind === "unauthenticated"
  ) {
    redirect("/login");
  } else {
    invitationsResult = { kind: "unavailable" };
  }

  return (
    <AuthenticatedShell profile={result.profile}>
      <ChampionshipList
        initialResult={initialResult}
        invitationsResult={invitationsResult}
      />
    </AuthenticatedShell>
  );
}
