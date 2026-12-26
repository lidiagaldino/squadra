export default function RosterLoading() {
  return (
    <main
      aria-busy="true"
      aria-live="polite"
      className="mx-auto w-full max-w-5xl animate-pulse space-y-5 px-4 py-8"
    >
      <div className="h-4 w-32 rounded bg-surface-container-high" />
      <div className="h-10 w-2/3 rounded bg-surface-container-high" />
      <div className="h-12 rounded bg-surface-container-high" />
      <div className="h-48 rounded-xl bg-surface-container-high" />
      <span className="sr-only">Carregando elenco...</span>
    </main>
  );
}
