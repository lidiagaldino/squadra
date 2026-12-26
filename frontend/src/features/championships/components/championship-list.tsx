"use client";

import { CircleAlert, LoaderCircle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { fetchChampionshipPageFromBff } from "@/features/championships/client/dashboard-api";
import type {
  ChampionshipListResult,
  ChampionshipPage,
} from "@/features/championships/types";
import { ReceivedInvitationsPanel } from "@/features/invitations/components/received-invitations-panel";
import type { InvitationListResult } from "@/features/invitations/types";
import { ChampionshipCard } from "./championship-card";
import { ChampionshipEmptyState } from "./championship-empty-state";

const unavailableMessage =
  "Não foi possível carregar seus campeonatos. Tente novamente em instantes.";

function resultMessage(
  result: Exclude<ChampionshipListResult, { kind: "loaded" }>,
) {
  if (result.kind === "unauthenticated") {
    return "Sua sessão expirou. Entre novamente para consultar seus campeonatos.";
  }
  return unavailableMessage;
}

export function ChampionshipList({
  invitationsResult,
  initialResult,
}: {
  initialResult: ChampionshipListResult;
  invitationsResult: InvitationListResult;
}) {
  const [pages, setPages] = useState<ChampionshipPage[]>(
    initialResult.kind === "loaded" ? [initialResult.page] : [],
  );
  const [error, setError] = useState(
    initialResult.kind === "loaded" ? null : resultMessage(initialResult),
  );
  const [isPending, startTransition] = useTransition();
  const items = pages.flatMap((page) => page.items);
  const nextCursor = pages.at(-1)?.nextCursor ?? null;

  function run(action: () => Promise<ChampionshipListResult>, append: boolean) {
    startTransition(async () => {
      const result = await action();
      if (result.kind !== "loaded") {
        setError(resultMessage(result));
        return;
      }
      setError(null);
      setPages((current) => {
        if (!append) return [result.page];
        const existingIds = new Set(
          current.flatMap((page) => page.items.map((item) => item.id)),
        );
        const uniqueItems = result.page.items.filter(
          (item) => !existingIds.has(item.id),
        );
        return [...current, { ...result.page, items: uniqueItems }];
      });
    });
  }

  if (error && items.length === 0) {
    return (
      <div className="space-y-5">
        <DashboardHeading />
        <ReceivedInvitationsPanel initialResult={invitationsResult} />
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar os campeonatos</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            disabled={isPending}
            onClick={() => run(() => fetchChampionshipPageFromBff(), false)}
          >
            {isPending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : (
              <RotateCcw aria-hidden="true" className="size-4" />
            )}
            Tentar novamente
          </Button>
          <Link
            className={buttonVariants({ variant: "outline" })}
            href="/auth/logout"
          >
            Sair da conta
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-6 md:gap-8">
        <DashboardHeading />
        <ReceivedInvitationsPanel initialResult={invitationsResult} />
        <ChampionshipEmptyState />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <DashboardHeading />
      <ReceivedInvitationsPanel initialResult={invitationsResult} />
      <section
        aria-label="Lista de campeonatos"
        className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2 lg:gap-6"
      >
        {items.map((item) => (
          <ChampionshipCard item={item} key={item.id} />
        ))}
      </section>

      {error ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar mais campeonatos</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {nextCursor ? (
        <div className="flex flex-col items-center gap-3 border-t border-outline-variant pt-4 sm:flex-row sm:justify-between">
          <p
            aria-live="polite"
            className="font-mono text-xs tabular-nums text-on-surface-variant"
          >
            {items.length}{" "}
            {items.length === 1
              ? "campeonato carregado"
              : "campeonatos carregados"}
          </p>
          <Button
            disabled={isPending}
            onClick={() =>
              run(() => fetchChampionshipPageFromBff(nextCursor), true)
            }
            variant="outline"
          >
            {isPending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : null}
            {isPending ? "Carregando…" : "Carregar mais"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function DashboardHeading() {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        <h1 className="font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-on-surface md:text-4xl md:leading-[42px]">
          Meus campeonatos
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
          Gerencie suas competições e responda aos convites recebidos.
        </p>
      </div>
      <Link
        className={`${buttonVariants()} hidden shrink-0 sm:inline-flex`}
        href="/championships/new"
      >
        Criar campeonato
      </Link>
    </header>
  );
}
