import { ChevronDown, LogOut } from "lucide-react";
import { CopySquadraIdentifier } from "./copy-squadra-identifier";

export type OrganizerProfile = {
  localUserId: string;
  displayName: string;
  email: string | null;
};

function initialsFor(profile: OrganizerProfile) {
  const name = profile.displayName.trim();

  if (name && name !== "Organizadora") {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toLocaleUpperCase("pt-BR");
  }

  return profile.email?.trim().charAt(0).toLocaleUpperCase("pt-BR") || "O";
}

type UserMenuProps = {
  profile: OrganizerProfile;
  compact?: boolean;
};

export function UserMenu({ profile, compact = false }: UserMenuProps) {
  const initials = initialsFor(profile);

  return (
    <details className={`user-menu group relative ${compact ? "" : "w-full"}`}>
      <summary
        className={`flex min-h-11 cursor-pointer list-none items-center rounded-md text-left text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden ${compact ? "w-11 justify-center p-0" : "w-full gap-3 p-2"}`}
      >
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
          {initials}
        </span>
        {!compact ? (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">
              {profile.displayName}
            </span>
            <span className="block truncate text-xs text-on-surface-variant">
              {profile.email ?? "Conta Squadra"}
            </span>
          </span>
        ) : null}
        {compact ? (
          <span className="sr-only">
            {profile.displayName} {profile.email ?? "Conta Squadra"}
          </span>
        ) : null}
        {!compact ? (
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        ) : null}
      </summary>
      <nav
        aria-label="Opções da conta"
        className={`user-menu-panel absolute z-40 w-64 rounded-md border border-outline-variant bg-surface-container-lowest p-2 shadow-lg ${compact ? "right-0 top-full mt-2" : "bottom-full left-0 mb-2"}`}
      >
        <div className="border-b border-border px-3 py-2">
          <p className="truncate text-sm font-semibold text-on-surface">
            {profile.displayName}
          </p>
          {profile.email ? (
            <p className="truncate text-xs text-on-surface-variant">
              {profile.email}
            </p>
          ) : (
            <p className="text-xs text-on-surface-variant">Conta Squadra</p>
          )}
        </div>
        <div className="space-y-2 border-b border-border px-3 py-3">
          <p className="text-xs font-semibold text-on-surface">
            Identificador Squadra
          </p>
          <p className="text-xs leading-5 text-on-surface-variant">
            Compartilhe este código para receber convites como colaboradora.
          </p>
          <fieldset className="min-w-0">
            <legend className="sr-only">Identificador Squadra</legend>
            <code className="block break-all rounded-sm bg-surface-container-low px-2 py-2 font-mono text-xs leading-5 text-on-surface">
              {profile.localUserId}
            </code>
          </fieldset>
          <CopySquadraIdentifier identifier={profile.localUserId} />
        </div>
        <a
          className="mt-1 flex min-h-11 items-center gap-2 rounded-sm px-3 text-sm font-medium text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          href="/auth/logout"
        >
          <LogOut aria-hidden="true" className="size-4" />
          Sair da conta
        </a>
      </nav>
    </details>
  );
}
