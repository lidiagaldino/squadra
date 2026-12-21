import {
  ArrowLeft,
  ArrowUpRight,
  KeyRound,
  MailPlus,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { ChampionshipDetails } from "@/features/championships/types";
import type { ChampionshipMemberPage } from "@/features/collaboration/types";
import type { OrganizerProfile } from "@/features/identity/types";
import { RemoveCollaboratorDialog } from "./remove-collaborator-dialog";

function date(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf())
    ? "—"
    : new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "medium",
        timeZone: "America/Sao_Paulo",
      }).format(parsed);
}

export function CollaboratorList({
  championship,
  page,
  profile,
  nextCursor,
}: {
  championship: ChampionshipDetails;
  page: ChampionshipMemberPage;
  profile: OrganizerProfile;
  nextCursor: string | null;
}) {
  const collaborators = page.items.filter(
    (member) => member.role === "COLLABORATOR",
  );
  const base = `/championships/${encodeURIComponent(championship.id)}/collaborators`;

  return (
    <AuthenticatedShell pageTitle="Organizadoras" profile={profile}>
      <div className="mx-auto w-full max-w-6xl space-y-6 sm:space-y-8">
        <Link
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          href={`/championships/${encodeURIComponent(championship.id)}`}
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
          Voltar ao campeonato
        </Link>

        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="font-mono text-xs tracking-wide text-on-surface-variant">
              {championship.name}
            </p>
            <h1 className="font-heading text-3xl leading-tight font-bold text-on-surface sm:text-4xl">
              Organizadoras
            </h1>
            <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
              Gerencie quem participa deste campeonato e as permissões de
              edição.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={`${base}/invitations`}
            >
              <KeyRound aria-hidden="true" className="size-4" />
              Convites enviados
            </Link>
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={`${base}/invite`}
            >
              <MailPlus aria-hidden="true" className="size-4" />
              Convidar organizadora
            </Link>
          </div>
        </header>

        <section aria-labelledby="membership-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                className="font-heading text-xl font-bold text-on-surface"
                id="membership-heading"
              >
                Acesso ao campeonato
              </h2>
              <p className="mt-1 text-sm text-on-surface-variant">
                {collaborators.length} colaboradora
                {collaborators.length === 1 ? "" : "s"} nesta página
              </p>
            </div>
            <Badge className="bg-lime-accent-container text-on-lime-accent-container">
              {championship.status === "DRAFT"
                ? "Rascunho privado"
                : championship.status}
            </Badge>
          </div>

          {collaborators.length === 0 ? (
            <Card className="items-center gap-4 px-5 py-10 text-center sm:px-10">
              <div className="flex size-14 items-center justify-center rounded-full bg-lime-accent-container text-on-lime-accent-container">
                <UserRound aria-hidden="true" className="size-7" />
              </div>
              <div className="max-w-md space-y-2">
                <h3 className="font-heading text-xl font-bold text-on-surface">
                  Nenhuma colaboradora além da proprietária
                </h3>
                <p className="text-sm leading-6 text-on-surface-variant">
                  Convide uma conta Squadra para ajudar na organização. O acesso
                  inicial será somente para visualização.
                </p>
              </div>
              <Link
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={`${base}/invite`}
              >
                <MailPlus aria-hidden="true" className="size-4" />
                Convidar organizadora
              </Link>
            </Card>
          ) : null}
          <div className="space-y-3">
            {page.items.map((member) => (
              <Card className="gap-0 p-4 sm:p-5" key={member.userId}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-primary">
                      <UserRound aria-hidden="true" className="size-5" />
                    </div>
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-on-surface">
                          {member.role === "OWNER"
                            ? "Proprietária"
                            : "Colaboradora"}
                        </h3>
                        <Badge
                          className={
                            member.role === "OWNER"
                              ? "bg-lime-accent-container text-on-lime-accent-container"
                              : "bg-surface-container-high text-on-surface"
                          }
                        >
                          {member.role === "OWNER" ? "OWNER" : "COLLABORATOR"}
                        </Badge>
                      </div>
                      <p className="break-all font-mono text-xs text-on-surface-variant">
                        <span className="sr-only">Identificador Squadra: </span>
                        {member.userId}
                      </p>
                      <p className="text-sm text-on-surface-variant">
                        {member.effectivePermissions.includes(
                          "EDIT_CHAMPIONSHIP",
                        )
                          ? "Visualiza e edita informações do campeonato"
                          : "Somente visualização"}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        Acesso desde{" "}
                        <time dateTime={member.createdAt}>
                          {date(member.createdAt)}
                        </time>
                      </p>
                    </div>
                  </div>
                  {member.role === "OWNER" ? (
                    <div className="inline-flex min-h-11 items-center gap-2 rounded-md bg-surface-container-low px-3 text-sm font-semibold text-on-surface-variant">
                      <ShieldCheck aria-hidden="true" className="size-4" />
                      Proprietária protegida
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Link
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        href={`${base}/${encodeURIComponent(member.userId)}/permissions`}
                      >
                        <KeyRound aria-hidden="true" className="size-4" />
                        Editar permissões
                      </Link>
                      <RemoveCollaboratorDialog
                        championshipId={championship.id}
                        member={member}
                      />
                    </div>
                  )}
                </div>
                {member.role === "COLLABORATOR" &&
                member.permissions.length > 0 ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-on-surface-variant">
                    <span className="font-semibold">Permissões explícitas</span>
                    <Badge className="bg-lime-accent-container text-on-lime-accent-container">
                      EDIT_CHAMPIONSHIP
                    </Badge>
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        </section>

        {nextCursor ? (
          <div className="flex justify-center border-t border-border pt-4">
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={`${base}?cursor=${encodeURIComponent(nextCursor)}`}
            >
              Carregar mais organizadoras{" "}
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        ) : null}

        <Alert className="border-outline-variant bg-surface-container-low text-on-surface">
          <ShieldCheck aria-hidden="true" className="text-primary" />
          <AlertTitle>Acesso privado ao campeonato</AlertTitle>
          <AlertDescription>
            As alterações de permissão são aplicadas nas próximas operações e
            registradas para auditoria. Dados de contato de outras contas não
            são exibidos.
          </AlertDescription>
        </Alert>
      </div>
    </AuthenticatedShell>
  );
}
