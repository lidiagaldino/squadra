"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  acceptInvitationAction,
  declineInvitationAction,
} from "@/features/invitations/server/actions";

type Feedback =
  | { kind: "accepted"; championshipId: string }
  | { kind: "declined" }
  | { kind: "conflict" }
  | { kind: "not-found" }
  | { kind: "unavailable" }
  | null;

export function InvitationDecisionActions({
  invitationId,
}: {
  invitationId: string;
}) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isPending, startTransition] = useTransition();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  function submit(action: "accept" | "decline") {
    if (
      isPending ||
      feedback?.kind === "accepted" ||
      feedback?.kind === "declined"
    ) {
      return;
    }
    startTransition(async () => {
      const result =
        action === "accept"
          ? await acceptInvitationAction(invitationId)
          : await declineInvitationAction(invitationId);

      if (result.kind === "unauthenticated") {
        router.replace("/login");
        return;
      }
      if (result.kind === "accepted" || result.kind === "declined") {
        setFeedback(result);
        router.refresh();
        return;
      }
      setFeedback({ kind: result.kind });
      if (result.kind === "conflict" || result.kind === "not-found") {
        router.refresh();
      }
    });
  }

  if (feedback?.kind === "accepted") {
    return (
      <div className="space-y-4">
        <Alert role="status">
          <AlertTitle>Convite aceito</AlertTitle>
          <AlertDescription>
            Você já pode acessar o campeonato com permissão somente para
            leitura.
          </AlertDescription>
        </Alert>
        <Link
          className={`${buttonVariants()} min-h-11 w-full sm:w-fit`}
          href={`/championships/${encodeURIComponent(feedback.championshipId)}`}
        >
          Acessar campeonato
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    );
  }

  if (feedback?.kind === "declined") {
    return (
      <Alert role="status">
        <AlertTitle>Convite recusado</AlertTitle>
        <AlertDescription>
          Sua resposta foi registrada. Você pode voltar para seus campeonatos.
        </AlertDescription>
      </Alert>
    );
  }

  const errorMessage =
    feedback?.kind === "conflict"
      ? "Este convite mudou ou expirou. Atualizamos o estado mais recente."
      : feedback?.kind === "not-found"
        ? "Este convite não está mais disponível."
        : feedback?.kind === "unavailable"
          ? "Não foi possível responder agora. Tente novamente mais tarde."
          : null;

  return (
    <div className="space-y-4">
      {errorMessage ? (
        <Alert role="alert" variant="destructive">
          <AlertTitle>Não foi possível responder ao convite</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <p className="text-sm leading-6 text-on-surface-variant">
        Ao aceitar, seu acesso inicial será somente para leitura. A proprietária
        poderá alterar as permissões depois.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          className="min-h-11 w-full sm:w-auto"
          data-hydrated={hydrated}
          disabled={isPending}
          onClick={() => submit("accept")}
        >
          {isPending ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : null}
          {isPending ? "Processando…" : "Aceitar convite"}
        </Button>
        <Button
          className="min-h-11 w-full sm:w-auto"
          data-hydrated={hydrated}
          disabled={isPending}
          onClick={() => submit("decline")}
          variant="outline"
        >
          Recusar convite
        </Button>
      </div>
      {isPending ? (
        <p aria-live="polite" className="sr-only" role="status">
          Enviando resposta ao convite.
        </p>
      ) : null}
    </div>
  );
}
