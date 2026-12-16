import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { SquadraWordmark } from "@/components/brand/squadra-wordmark";

const providerLogin = "/auth/login";

export default function LoginPage() {
  return (
    <main className="grid min-h-screen bg-surface lg:grid-cols-2">
      <aside className="relative hidden min-h-screen overflow-hidden bg-primary lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-12">
        <Image
          alt=""
          className="object-cover opacity-30 mix-blend-luminosity"
          fill
          priority
          sizes="50vw"
          src="/images/auth-split-football.jpg"
        />
        <div className="absolute inset-0 bg-primary/75" />
        <a
          className="relative z-10 w-fit rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-accent-container"
          href="/"
        >
          <SquadraWordmark inverse size="large" />
        </a>
        <div className="relative z-10 max-w-xl space-y-6 text-white">
          <span className="inline-flex min-h-7 items-center gap-2 rounded-full border border-white/30 bg-primary-container px-3 py-1 text-xs font-semibold">
            <ShieldCheck aria-hidden="true" className="size-4" />
            Auth0 Universal Login
          </span>
          <div className="space-y-4">
            <h1 className="font-heading text-4xl leading-[1.15] font-bold tracking-[-0.5px] xl:text-5xl xl:leading-[54px] xl:tracking-[-1px]">
              Organização de jogo oficial para cada campeonato de várzea e liga
              comunitária.
            </h1>
            <p className="max-w-prose text-base leading-6 text-white/85">
              Tabelas, equipes e súmulas em um só lugar.
            </p>
          </div>
          <div className="flex items-center gap-3 border-t border-white/25 pt-5 text-sm text-white/85">
            <ShieldCheck
              aria-hidden="true"
              className="size-5 text-lime-accent-container"
            />
            Acesso protegido pelo provedor de identidade.
          </div>
        </div>
        <p className="relative z-10 text-xs text-white/75">
          Squadra · Futebol feminino amador
        </p>
      </aside>

      <section className="flex min-h-screen flex-col px-4 py-5 sm:px-6 lg:px-10 xl:px-16">
        <header className="flex min-h-12 items-center justify-between">
          <a
            aria-label="Voltar para a página inicial"
            className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-on-surface-variant transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:hidden"
            href="/"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar ao início
          </a>
          <a
            className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:hidden"
            href="/"
          >
            <SquadraWordmark />
          </a>
          <a
            className="hidden rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:inline-flex"
            href="/"
          >
            <SquadraWordmark />
          </a>
          <span className="hidden text-sm text-on-surface-variant lg:inline">
            Acesso seguro
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center py-10 lg:py-12">
          <section className="w-full max-w-md space-y-6 rounded-lg border border-outline-variant bg-surface-container-lowest p-6 sm:p-8">
            <div className="space-y-3">
              <span className="inline-flex min-h-7 items-center gap-2 rounded-full bg-lime-accent-container px-3 py-1 text-xs font-semibold text-on-lime-accent-container">
                <ShieldCheck aria-hidden="true" className="size-4" />
                Acesso via Auth0
              </span>
              <h1 className="font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-on-surface sm:text-3xl sm:leading-9">
                Entre na sua conta ou crie um novo perfil
              </h1>
              <p className="text-sm leading-6 text-on-surface-variant">
                Acesse seu painel de campeonatos ou comece a organizar sua
                primeira competição feminina.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <a
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={providerLogin}
              >
                Entrar com Auth0
                <ArrowRight aria-hidden="true" className="size-4" />
              </a>
              <a
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-outline-variant bg-surface-container-lowest px-6 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={`${providerLogin}?screen_hint=signup`}
              >
                Criar conta gratuita
              </a>
              <a
                className="inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={`${providerLogin}?screen_hint=reset-password`}
              >
                Esqueci minha senha
              </a>
            </div>

            <div
              className="flex items-start gap-3 rounded border border-outline-variant bg-surface-container-low p-4 text-sm leading-5 text-on-surface-variant"
              role="status"
            >
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-primary"
              />
              <p>
                Você será direcionada ao ambiente seguro do Auth0. O Squadra não
                armazena senhas.
              </p>
            </div>
          </section>
        </div>

        <footer className="flex min-h-11 items-center justify-center text-xs text-on-surface-variant lg:justify-between">
          <span>Squadra · Acesso protegido</span>
          <span className="hidden lg:inline">Português (BR)</span>
        </footer>
      </section>
    </main>
  );
}
