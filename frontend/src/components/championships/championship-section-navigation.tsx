import Link from "next/link";
import type { ChampionshipDetails } from "@/features/championships/types";

export function ChampionshipSectionNavigation({
  championshipId,
  membershipRole,
  active,
}: {
  championshipId: string;
  membershipRole: ChampionshipDetails["membershipRole"];
  active:
    | "details"
    | "categories"
    | "teams"
    | "athletes"
    | "organizers"
    | "invitations";
}) {
  const base = `/championships/${encodeURIComponent(championshipId)}`;
  const tabs = [
    { id: "details", label: "Informações", href: base },
    { id: "categories", label: "Categorias", href: `${base}/categories` },
    { id: "teams", label: "Equipes", href: `${base}/teams` },
    { id: "athletes", label: "Atletas", href: `${base}/athletes` },
    ...(membershipRole === "OWNER"
      ? [
          {
            id: "organizers" as const,
            label: "Organizadoras",
            href: `${base}/collaborators`,
          },
          {
            id: "invitations" as const,
            label: "Convites",
            href: `${base}/collaborators/invitations`,
          },
        ]
      : []),
  ] as const;

  return (
    <nav
      aria-label="Seções do campeonato"
      className="-mx-1 flex gap-1 overflow-x-auto border-b border-outline-variant px-1"
    >
      {tabs.map((tab) => (
        <Link
          aria-current={active === tab.id ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center border-b-2 px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${
            active === tab.id
              ? "border-primary text-primary"
              : "border-transparent text-on-surface-variant hover:text-on-surface"
          }`}
          href={tab.href}
          key={tab.id}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
