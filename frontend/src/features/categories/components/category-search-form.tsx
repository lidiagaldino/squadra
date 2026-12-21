"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { validateCategoryQuery } from "@/features/categories/validation";

export function CategorySearchForm({
  action,
  query,
}: {
  action: string;
  query: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(query ?? "");
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="min-w-0 flex-1">
      <form
        action={action}
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          const validationError = validateCategoryQuery(value);
          if (validationError) {
            setError(validationError);
            return;
          }
          const params = new URLSearchParams({ q: value });
          router.push(`${action}?${params.toString()}`);
        }}
      >
        <label className="sr-only" htmlFor="category-search">
          Buscar categorias
        </label>
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-on-surface-variant"
          />
          <input
            aria-describedby={error ? "category-search-error" : undefined}
            aria-invalid={Boolean(error)}
            autoComplete="off"
            className="min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest pr-3 pl-10 text-base text-on-surface outline-none placeholder:text-on-surface-variant focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="category-search"
            maxLength={400}
            name="q"
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
            placeholder="Buscar pelo nome"
            required
            type="search"
            value={value}
          />
        </div>
        <button
          className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-lg border border-outline-variant px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          type="submit"
        >
          Buscar
        </button>
      </form>
      {error ? (
        <p
          className="mt-2 text-sm text-on-error-container"
          id="category-search-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
