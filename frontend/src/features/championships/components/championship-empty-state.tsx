import { Plus, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

const firstSteps = [
  {
    number: "PASSO 01",
    title: "Defina o formato",
    description:
      "Escolha como a competição será disputada e informe o local dos jogos.",
  },
  {
    number: "PASSO 02",
    title: "Cadastre as equipes",
    description:
      "Adicione as equipes participantes quando o cadastro estiver disponível.",
  },
  {
    number: "PASSO 03",
    title: "Publique a tabela",
    description:
      "Acompanhe cada rodada pelo celular depois de organizar sua competição.",
  },
];

export function ChampionshipEmptyState() {
  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-on-surface md:text-4xl md:leading-[42px]">
            Meus campeonatos
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
            Gerencie suas competições e acesse os detalhes de cada campeonato.
          </p>
        </div>
        <Link
          className={`${buttonVariants()} hidden shrink-0 sm:inline-flex`}
          href="/championships/new"
        >
          <Plus aria-hidden="true" className="size-4" />
          Novo campeonato
        </Link>
      </header>

      <article className="grid grid-cols-1 items-center gap-5 rounded-lg border border-outline-variant bg-surface-container-lowest p-4 sm:p-6 lg:grid-cols-[256px_minmax(0,1fr)] lg:gap-8 lg:p-8">
        <div className="overflow-hidden rounded-md border border-outline-variant bg-surface">
          <Image
            alt="Ilustração tática de um campo de futebol em verde-floresta e linhas lima"
            className="h-44 w-full object-cover"
            height={896}
            loading="eager"
            sizes="(min-width: 1024px) 256px, 100vw"
            src="/images/empty-pitch-tactical.jpg"
            width={1200}
          />
        </div>

        <div className="flex flex-col items-start gap-4 lg:gap-5">
          <span className="inline-flex min-h-7 items-center rounded-full bg-lime-accent-container px-3 py-1 text-xs font-semibold text-on-lime-accent-container">
            Campeonatos
          </span>
          <div className="space-y-2">
            <h2 className="font-heading text-xl leading-[26px] font-bold text-on-surface sm:text-2xl sm:leading-[30px]">
              Você ainda não tem campeonatos
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
              Crie seu primeiro campeonato para começar a organizar sua
              competição. Ele ficará privado até que você decida o contrário.
            </p>
          </div>
          <div>
            <Link
              className={`${buttonVariants()} w-full sm:w-auto`}
              href="/championships/new"
            >
              <Plus aria-hidden="true" className="size-4" />
              Criar campeonato
            </Link>
          </div>
          <p className="flex items-start gap-2 text-xs leading-5 text-on-surface-variant">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-primary"
            />
            Seus campeonatos começam privados e são visíveis somente para quem
            tem acesso.
          </p>
        </div>
      </article>

      <section aria-labelledby="first-steps-heading" className="space-y-4">
        <h2
          className="font-heading text-base leading-[22px] font-semibold text-on-surface"
          id="first-steps-heading"
        >
          Como começar sua primeira competição
        </h2>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
          {firstSteps.map(({ number, title, description }) => (
            <article
              className="flex h-full flex-col gap-2 rounded-md border border-outline-variant bg-surface-container-low p-4"
              key={number}
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                {number}
              </span>
              <h3 className="text-base leading-[22px] font-semibold text-on-surface">
                {title}
              </h3>
              <p className="text-sm leading-5 text-on-surface-variant">
                {description}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
