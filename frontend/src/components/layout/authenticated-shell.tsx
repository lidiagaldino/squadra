import {
  ClipboardList,
  type LucideIcon,
  Plus,
  Settings2,
  ShieldCheck,
  Trophy,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { SquadraWordmark } from "@/components/brand/squadra-wordmark";
import type { OrganizerProfile } from "@/components/layout/user-menu";
import { UserMenu } from "@/components/layout/user-menu";
import { buttonVariants } from "@/components/ui/button";

const unavailableItems = [
  { label: "Equipes", icon: UsersRound },
  { label: "Jogos e súmulas", icon: ClipboardList },
  { label: "Configurações", icon: Settings2 },
];

function DisabledNavigationItem({
  label,
  Icon,
  mobile = false,
}: {
  label: string;
  Icon: LucideIcon;
  mobile?: boolean;
}) {
  return (
    <span
      aria-disabled="true"
      className={`flex min-h-11 items-center text-on-surface-variant opacity-60 ${mobile ? "flex-col justify-center gap-1 rounded-sm px-1 py-1 text-[10px] leading-3" : "gap-3 rounded-md px-3 py-2 text-sm"}`}
      title="Disponível em uma próxima etapa"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className={mobile ? "text-center" : "flex-1"}>{label}</span>
      <span className="sr-only">Disponível em uma próxima etapa</span>
      {!mobile ? (
        <span className="text-[10px] font-semibold uppercase tracking-wide">
          Em breve
        </span>
      ) : null}
    </span>
  );
}

function ChampionshipNavigation({ mobile = false }: { mobile?: boolean }) {
  return (
    <nav aria-label={mobile ? "Navegação móvel" : "Menu principal"}>
      <ul
        className={`flex ${mobile ? "grid grid-cols-4 gap-1" : "flex-col gap-1"}`}
      >
        <li>
          <Link
            aria-current="page"
            className={`flex min-h-11 items-center bg-primary text-primary-foreground transition-colors hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${mobile ? "flex-col justify-center gap-1 rounded-sm px-1 py-1 text-[10px] leading-3" : "gap-3 rounded-md px-3 py-2 text-sm font-semibold"}`}
            href="/dashboard"
          >
            <Trophy aria-hidden="true" className="size-5 shrink-0" />
            <span className={mobile ? "text-center" : "flex-1"}>
              Meus campeonatos
            </span>
          </Link>
        </li>
        {unavailableItems.map(({ label, icon: Icon }) => (
          <li key={label}>
            <DisabledNavigationItem Icon={Icon} label={label} mobile={mobile} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function AuthenticatedShell({
  children,
  profile,
  pageTitle = "Meus campeonatos",
}: {
  children: ReactNode;
  profile: OrganizerProfile;
  pageTitle?: string;
}) {
  return (
    <div className="min-h-screen bg-surface lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:bg-surface-container-lowest focus:px-4 focus:py-3 focus:text-primary"
        href="#main-content"
      >
        Pular para o conteúdo
      </a>
      <aside className="hidden min-h-screen flex-col justify-between border-r border-outline-variant bg-surface-container-lowest p-4 lg:flex">
        <div className="flex flex-col gap-6">
          <Link className="flex min-h-11 items-center px-2" href="/dashboard">
            <SquadraWordmark />
          </Link>
          <div>
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
              Área da organizadora
            </p>
            <ChampionshipNavigation />
          </div>
        </div>
        <UserMenu profile={profile} />
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-4 border-b border-outline-variant bg-surface-container-lowest px-4 py-2 lg:px-6">
          <Link className="lg:hidden" href="/dashboard">
            <SquadraWordmark />
          </Link>
          <div className="hidden min-w-0 items-center gap-2 text-sm text-on-surface-variant lg:flex">
            <ShieldCheck aria-hidden="true" className="size-4" />
            <span>Área da organizadora</span>
            <span aria-hidden="true">/</span>
            <span className="truncate font-medium text-on-surface">
              {pageTitle}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              aria-label="Criar novo campeonato"
              className={`${buttonVariants({ size: "sm" })} hidden lg:inline-flex`}
              href="/championships/new"
            >
              <Plus aria-hidden="true" className="size-4 shrink-0" />
              <span className="sm:hidden">Novo</span>
              <span className="hidden sm:inline">Novo campeonato</span>
            </Link>
            <div className="lg:hidden">
              <UserMenu compact profile={profile} />
            </div>
          </div>
        </header>

        <main
          className="mx-auto min-h-0 w-full max-w-[1200px] flex-1 px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-8"
          id="main-content"
        >
          {children}
        </main>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline-variant bg-surface-container-lowest px-2 pb-2 pt-1 lg:hidden">
        <ChampionshipNavigation mobile />
      </div>
    </div>
  );
}
