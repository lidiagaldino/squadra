"use client";

import { Filter, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { ChampionshipCategory } from "@/features/categories/types";
import { validateTeamQuery } from "@/features/teams/validation";

export function TeamSearchForm({
  action,
  query,
  categoryId,
  categories,
}: {
  action: string;
  query: string | null;
  categoryId: string | null;
  categories: ChampionshipCategory[];
}) {
  const router = useRouter();
  const [value, setValue] = useState(query ?? "");
  const [selectedCategory, setSelectedCategory] = useState(categoryId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setValue(query ?? "");
    setSelectedCategory(categoryId ?? "");
    setError(null);
  }, [query, categoryId]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedQuery = value.trim().replace(/\s+/gu, " ");
    const validationError = normalizedQuery ? validateTeamQuery(value) : null;
    if (validationError) {
      setError(validationError);
      return;
    }
    const params = new URLSearchParams();
    if (normalizedQuery) params.set("q", value);
    if (selectedCategory) params.set("categoryId", selectedCategory);
    startTransition(() => {
      const search = params.toString();
      router.push(search ? `${action}?${search}` : action);
    });
  }

  return (
    <form
      action={action}
      aria-busy={pending}
      className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.65fr)_auto]"
      onSubmit={submit}
    >
      <div className="min-w-0">
        <label className="sr-only" htmlFor="team-search">
          Buscar equipe
        </label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-on-surface-variant"
          />
          <input
            aria-describedby={error ? "team-search-error" : undefined}
            aria-invalid={Boolean(error)}
            autoComplete="off"
            className="min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest pr-3 pl-10 text-base text-on-surface outline-none placeholder:text-on-surface-variant focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="team-search"
            maxLength={400}
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
            placeholder="Buscar pelo nome"
            type="search"
            value={value}
          />
        </div>
      </div>
      <div className="min-w-0">
        <label className="sr-only" htmlFor="team-category-filter">
          Filtrar por categoria
        </label>
        <select
          className="min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
          id="team-category-filter"
          onChange={(event) => setSelectedCategory(event.target.value)}
          value={selectedCategory}
        >
          <option value="">Todas as categorias</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>
      <button
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-outline-variant px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <Filter aria-hidden="true" className="size-4" />
        {pending ? "Aplicando…" : "Filtrar equipes"}
      </button>
      {error ? (
        <p
          className="text-sm text-on-error-container md:col-span-3"
          id="team-search-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
