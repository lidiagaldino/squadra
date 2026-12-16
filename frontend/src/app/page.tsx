import {
  ArrowRight,
  CalendarDays,
  Goal,
  HeartHandshake,
  UsersRound,
} from "lucide-react";
import Image from "next/image";
import { SquadraWordmark } from "@/components/brand/squadra-wordmark";

const features = [
  {
    title: "Tabela e rodadas",
    description:
      "Organize confrontos e mantenha horários e campos em um calendário claro.",
    icon: CalendarDays,
  },
  {
    title: "Equipes organizadas",
    description:
      "Reúna informações da competição em um só lugar, com clareza para quem participa.",
    icon: UsersRound,
  },
  {
    title: "Resultados da partida",
    description:
      "Acompanhe os resultados e a classificação direto do celular, à beira do campo.",
    icon: Goal,
  },
];

const proofPoints = [
  { value: "2 MIN", label: "Para abrir sua competição" },
  { value: "100% MOBILE", label: "Atualize pelo celular" },
  { value: "ZERO PLANILHAS", label: "Tabela e jogos em um lugar" },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface-container-lowest">
        <div className="mx-auto flex min-h-16 max-w-[1280px] items-center justify-between gap-2 px-4 py-2 md:px-6 lg:px-8">
          <a
            className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href="/"
          >
            <SquadraWordmark />
          </a>
          <nav
            aria-label="Navegação principal"
            className="hidden items-center gap-6 lg:flex"
          >
            <a
              className="min-h-11 content-center text-sm font-semibold text-on-surface-variant transition-colors hover:text-primary"
              href="#recursos"
            >
              Recursos
            </a>
            <a
              className="min-h-11 content-center text-sm font-semibold text-on-surface-variant transition-colors hover:text-primary"
              href="#para-organizadoras"
            >
              Para organizadoras
            </a>
            <a
              className="min-h-11 content-center text-sm font-semibold text-on-surface-variant transition-colors hover:text-primary"
              href="#comunidade"
            >
              Comunidade
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <a
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-5"
              href="/login"
            >
              Entrar
            </a>
            <a
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-5"
              href="/auth/login?screen_hint=signup"
            >
              <span className="sm:hidden">Criar conta</span>
              <span className="hidden sm:inline">Criar conta gratuita</span>
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 md:py-12 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-8">
            <div className="flex flex-col items-start gap-6 lg:col-span-6 lg:row-start-1">
              <span className="inline-flex min-h-7 items-center rounded-full bg-lime-accent-container px-3 py-1 text-xs font-semibold text-on-lime-accent-container">
                Futebol feminino amador
              </span>
              <h1 className="max-w-[15ch] font-heading text-[32px] leading-[1.2] font-extrabold tracking-[-0.5px] text-balance text-on-surface md:text-[48px] md:leading-[54px] md:tracking-[-1px]">
                Organize campeonatos do primeiro apito à final.
              </h1>
              <p className="max-w-prose text-base leading-6 text-pretty text-on-surface-variant">
                O Squadra reúne tabelas, equipes e resultados em uma plataforma
                feita para organizadoras, capitãs e atletas que constroem o
                futebol feminino nos campos da cidade.
              </p>
              <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
                <a
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-lime-accent-container px-6 text-sm font-semibold text-on-lime-accent-container transition-colors hover:bg-secondary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  href="/auth/login?screen_hint=signup"
                >
                  Criar conta gratuita
                  <ArrowRight aria-hidden="true" className="size-5" />
                </a>
                <a
                  className="inline-flex min-h-12 items-center justify-center rounded-md border border-outline-variant bg-surface-container-lowest px-6 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  href="#recursos"
                >
                  Ver como funciona
                </a>
              </div>
            </div>

            <div className="flex flex-col gap-4 lg:col-span-6 lg:col-start-7 lg:row-span-2 lg:row-start-1">
              <div className="overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest">
                <Image
                  alt="Atletas de futebol feminino amador comemorando em campo gramado ao entardecer"
                  className="h-64 w-full object-cover sm:h-80 lg:h-[420px]"
                  height={768}
                  priority
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  src="/images/hero-womens-football.jpg"
                  width={1376}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:hidden">
                {proofPoints.map(({ value, label }) => (
                  <div
                    className="flex min-h-20 flex-col justify-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest p-2 sm:p-4"
                    key={value}
                  >
                    <span className="font-mono text-xs font-semibold tabular-nums text-primary sm:text-sm">
                      {value}
                    </span>
                    <span className="text-[11px] leading-4 text-on-surface-variant sm:text-xs">
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="hidden grid-cols-3 gap-3 border-t border-outline-variant pt-4 lg:col-span-6 lg:row-start-2 lg:grid">
              {proofPoints.map(({ value, label }) => (
                <div className="flex flex-col gap-1" key={value}>
                  <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                    {value}
                  </span>
                  <span className="text-sm leading-5 text-on-surface-variant">
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="features-heading"
          className="border-y border-outline-variant bg-surface-container-low py-10 md:py-12"
          id="recursos"
        >
          <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 sm:px-6 md:gap-8 lg:px-8">
            <div className="max-w-3xl">
              <h2
                className="font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-balance text-on-surface md:text-4xl md:leading-[42px]"
                id="features-heading"
              >
                Menos improviso nos bastidores, mais foco dentro das quatro
                linhas.
              </h2>
              <p className="mt-3 text-sm leading-5 text-on-surface-variant">
                Tudo o que uma organizadora precisa para tirar a competição do
                papel e manter as equipes informadas.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {features.map(({ title, description, icon: Icon }) => (
                <article
                  className="flex h-full flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container-lowest p-6"
                  key={title}
                >
                  <span className="inline-flex size-11 items-center justify-center rounded-md bg-surface-container text-primary">
                    <Icon aria-hidden="true" className="size-6" />
                  </span>
                  <div className="space-y-2">
                    <h3 className="font-heading text-xl leading-[26px] font-bold text-on-surface">
                      {title}
                    </h3>
                    <p className="text-sm leading-5 text-on-surface-variant">
                      {description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="organizer-heading"
          className="mx-auto hidden max-w-[1280px] px-8 py-12 lg:block lg:py-16"
          id="para-organizadoras"
        >
          <div className="grid grid-cols-2 gap-8">
            <article className="flex flex-col justify-between gap-6 rounded-lg border border-outline-variant bg-surface-container-lowest p-8">
              <div className="space-y-3">
                <p className="font-mono text-xs font-semibold tracking-wide text-primary">
                  PARA ORGANIZADORAS
                </p>
                <h2
                  className="font-heading text-2xl leading-[30px] font-bold tracking-[-0.25px] text-on-surface"
                  id="organizer-heading"
                >
                  Controle da competição em um só painel
                </h2>
                <p className="text-sm leading-6 text-on-surface-variant">
                  Organize informações, acompanhe cada etapa e mantenha as
                  participantes atualizadas sem retrabalho manual.
                </p>
              </div>
              <a
                className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href="/auth/login?screen_hint=signup"
              >
                Conheça o Squadra
                <ArrowRight aria-hidden="true" className="size-4" />
              </a>
            </article>
            <article className="flex flex-col justify-between gap-6 rounded-lg border border-outline-variant bg-surface-container-low p-8">
              <span className="inline-flex size-11 items-center justify-center rounded-md bg-surface-container text-primary">
                <HeartHandshake aria-hidden="true" className="size-6" />
              </span>
              <div className="space-y-3">
                <h3 className="font-heading text-xl font-bold text-on-surface">
                  Feito para quem faz o futebol acontecer
                </h3>
                <p className="text-sm leading-6 text-on-surface-variant">
                  Uma experiência responsiva para organizadoras, capitãs e
                  atletas, no campo e fora dele.
                </p>
              </div>
            </article>
          </div>
        </section>

        <section
          className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 md:py-12 lg:px-8 lg:py-16"
          id="comunidade"
        >
          <div className="flex flex-col gap-6 rounded-lg bg-primary p-6 text-primary-foreground md:flex-row md:items-center md:justify-between md:gap-8 md:p-8">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-balance md:text-4xl md:leading-[42px]">
                Pronta para colocar sua copa em campo?
              </h2>
              <p className="text-sm leading-6 text-primary-foreground/90">
                Crie sua conta com acesso seguro pelo Auth0 e comece a organizar
                sua competição.
              </p>
            </div>
            <a
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-md bg-lime-accent-container px-6 text-sm font-semibold text-on-lime-accent-container transition-colors hover:bg-secondary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-accent-container"
              href="/auth/login?screen_hint=signup"
            >
              Começar agora
              <ArrowRight aria-hidden="true" className="size-5" />
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline-variant bg-surface-container-lowest py-6">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <SquadraWordmark />
            <span className="text-xs leading-5 text-on-surface-variant">
              Feito para o futebol feminino amador
            </span>
          </div>
          <div className="flex items-center gap-5 text-xs font-semibold text-on-surface-variant">
            <a
              className="min-h-11 content-center hover:text-primary"
              href="/login"
            >
              Entrar
            </a>
            <a
              className="min-h-11 content-center hover:text-primary"
              href="/auth/login?screen_hint=signup"
            >
              Criar conta
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
