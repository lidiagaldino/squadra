"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function CopySquadraIdentifier({ identifier }: { identifier: string }) {
  const [feedback, setFeedback] = useState<"copied" | "failed" | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => setHydrated(true), []);

  async function copyIdentifier() {
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(identifier);
      setFeedback("copied");
    } catch {
      setFeedback("failed");
    }
  }

  return (
    <div className="space-y-1">
      <Button
        className="min-h-11 w-full justify-start"
        onClick={copyIdentifier}
        data-hydrated={hydrated}
        type="button"
        variant="outline"
      >
        {feedback === "copied" ? (
          <Check aria-hidden="true" className="size-4" />
        ) : (
          <Copy aria-hidden="true" className="size-4" />
        )}
        Copiar identificador
      </Button>
      {feedback ? (
        <p
          aria-live="polite"
          className="text-xs leading-5 text-on-surface-variant"
          role="status"
        >
          {feedback === "copied"
            ? "Identificador copiado."
            : "Não foi possível copiar. Selecione e copie o código acima."}
        </p>
      ) : null}
    </div>
  );
}
