import { Activity, CheckCircle2, CircleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { getBootstrapStatus } from "@/lib/api/bootstrap";

export default async function Home() {
  const result = await getBootstrapStatus();
  const isAvailable = result.kind === "available" && result.status === "UP";

  return (
    <main className="flex min-h-full flex-1 items-center bg-muted/40 px-5 py-12 sm:px-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <header className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Activity aria-hidden="true" className="size-4" />
            Squadra · ambiente local
          </div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Fundação técnica
          </h1>
          <p className="max-w-2xl text-base leading-7 text-muted-foreground">
            Estado da comunicação entre a aplicação web e a API. Esta página é
            servida pelo Next.js e consulta o backend no servidor.
          </p>
        </header>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-heading text-base leading-snug font-medium">
                  API Squadra
                </h2>
                <CardDescription>
                  Verificação técnica do serviço backend
                </CardDescription>
              </div>
              <Badge variant={isAvailable ? "secondary" : "outline"}>
                {isAvailable ? "Disponível" : "Indisponível"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {isAvailable ? (
              <div className="flex items-start gap-3 rounded-lg border bg-background p-4">
                <CheckCircle2
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0 text-emerald-700"
                />
                <div className="space-y-1">
                  <p className="font-medium">Conexão estabelecida</p>
                  <p className="text-sm text-muted-foreground">
                    Serviço <code className="font-mono">{result.service}</code>{" "}
                    respondeu com estado{" "}
                    <code className="font-mono">{result.status}</code>.
                  </p>
                </div>
              </div>
            ) : (
              <Alert variant="destructive">
                <CircleAlert aria-hidden="true" />
                <AlertTitle>Backend indisponível</AlertTitle>
                <AlertDescription>
                  Não foi possível confirmar o estado da API. Verifique se o
                  backend local está em execução e tente novamente.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        <footer className="text-sm text-muted-foreground">
          I00 · Fundação técnica do Squadra
        </footer>
      </div>
    </main>
  );
}
