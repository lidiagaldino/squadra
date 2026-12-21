import { redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ChampionshipForm } from "@/features/championships/components/championship-form";
import { getAdminAccess } from "@/features/identity/server/admin-access";

export default async function NewChampionshipPage() {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") {
    redirect("/login");
  }
  if (access.kind === "unavailable") {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <Alert className="max-w-xl" variant="destructive">
          <AlertTitle>Não foi possível abrir a criação</AlertTitle>
          <AlertDescription>
            Sua sessão continua protegida. Tente novamente ou saia da conta.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  return (
    <AuthenticatedShell pageTitle="Criar campeonato" profile={access.profile}>
      <ChampionshipForm />
    </AuthenticatedShell>
  );
}
