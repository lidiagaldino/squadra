import Link from "next/link";
import { SquadraWordmark } from "@/components/brand/squadra-wordmark";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4 py-12 text-on-surface">
      <div className="flex w-full max-w-lg flex-col gap-8">
        <Link
          aria-label="Squadra — início"
          className="w-fit rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          href="/"
        >
          <SquadraWordmark />
        </Link>
        <Card
          aria-labelledby="not-found-title"
          className="gap-5 border-outline-variant bg-surface-container-lowest p-6 sm:p-8"
        >
          <p className="font-mono text-sm font-semibold text-primary">404</p>
          <div className="flex flex-col gap-2">
            <h1
              className="font-heading text-2xl leading-tight font-bold"
              id="not-found-title"
            >
              Esta página não existe
            </h1>
            <p className="text-sm leading-6 text-on-surface-variant">
              O endereço pode estar incorreto ou o conteúdo não está disponível.
            </p>
          </div>
          <Link className={`${buttonVariants()} w-fit`} href="/">
            Voltar ao início
          </Link>
        </Card>
      </div>
    </main>
  );
}
