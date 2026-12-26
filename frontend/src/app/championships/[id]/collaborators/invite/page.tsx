import { CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { InviteOrganizerForm } from "@/features/collaboration/components/invite-organizer-form";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type PageProps = { params: Promise<{ id: string }> };

export default async function InviteOrganizerPage({ params }: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable")
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir convites</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </main>
    );
  const { id } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    if (championship.membershipRole !== "OWNER") {
      return (
        <AuthenticatedShell
          pageTitle="Convidar organizadora"
          profile={access.profile}
        >
          <div className="mx-auto max-w-2xl">
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Gestão exclusiva da proprietária</AlertTitle>
              <AlertDescription>
                Somente a proprietária pode convidar organizadoras.
              </AlertDescription>
            </Alert>
            <Link
              className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
              href={`/championships/${id}`}
            >
              Voltar ao campeonato
            </Link>
          </div>
        </AuthenticatedShell>
      );
    }
    return (
      <AuthenticatedShell
        pageTitle="Convidar organizadora"
        profile={access.profile}
      >
        <InviteOrganizerForm championshipId={championship.id} />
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
        pageTitle="Convidar organizadora"
        profile={access.profile}
      >
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir convites</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
}
