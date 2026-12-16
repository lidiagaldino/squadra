import { ArrowRight, CalendarDays, LockKeyhole, MapPin } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ChampionshipListItem } from "@/lib/api/championship-types";

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

function dateRange(item: ChampionshipListItem): string {
  if (!item.startDate || !item.endDate) return "Data a definir";
  return `${formatDate(item.startDate)} – ${formatDate(item.endDate)}`;
}

export function ChampionshipCard({ item }: { item: ChampionshipListItem }) {
  return (
    <Card className="h-full justify-between gap-5 p-4 sm:p-6">
      <CardContent className="flex flex-col gap-4 p-0">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="h-6 bg-warning-container px-2.5 text-on-warning-container">
            {item.status === "DRAFT" ? "Rascunho" : item.status}
          </Badge>
          <Badge className="h-6 gap-1.5 bg-surface-container-high px-2.5 text-on-surface">
            <LockKeyhole aria-hidden="true" className="size-3.5" />
            {item.isPublished ? "Público" : "Privado"}
          </Badge>
          <Badge className="h-6 bg-lime-accent-container px-2.5 text-on-lime-accent-container">
            {item.membershipRole === "OWNER"
              ? "Organizadora"
              : item.membershipRole}
          </Badge>
        </div>

        <CardHeader className="gap-3 p-0">
          <CardTitle className="break-words text-lg leading-6 sm:text-xl">
            {item.name}
          </CardTitle>
          <div className="flex flex-col gap-2 text-sm leading-5 text-on-surface-variant">
            <p className="flex items-start gap-2">
              <CalendarDays
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <span className="font-mono tabular-nums">{dateRange(item)}</span>
            </p>
            <p className="flex items-start gap-2">
              <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span className="break-words">
                {item.location ?? "Local a definir"}
              </span>
            </p>
          </div>
        </CardHeader>
      </CardContent>

      <CardFooter className="justify-end border-t border-outline-variant bg-transparent p-0 pt-3">
        <Link
          aria-label={`Ver detalhes: ${item.name}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
          href={`/championships/${encodeURIComponent(item.id)}`}
        >
          Ver detalhes
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </CardFooter>
    </Card>
  );
}
