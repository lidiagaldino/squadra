type SquadraWordmarkProps = {
  inverse?: boolean;
  size?: "default" | "large";
};

export function SquadraWordmark({
  inverse = false,
  size = "default",
}: SquadraWordmarkProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 ${inverse ? "text-white" : "text-primary"}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-sm font-heading font-extrabold ${inverse ? "bg-lime-accent-container text-primary" : "bg-primary text-lime-accent-container"} ${size === "large" ? "size-11 text-2xl" : "size-9 text-xl"}`}
      >
        S
      </span>
      <span
        className={`font-heading font-bold tracking-tight ${size === "large" ? "text-2xl" : "text-xl"}`}
      >
        Squadra
      </span>
    </span>
  );
}
