export type ChampionshipSummary = {
  id: string;
  name: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  location: string | null;
  timeZone: string;
  status: "DRAFT";
  isPublished: false;
  createdAt: string;
  updatedAt: string;
};

export type ChampionshipFormValues = {
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  location: string;
  timeZone: string;
};

export type ChampionshipActionState =
  | { kind: "idle"; values: ChampionshipFormValues }
  | {
      kind: "invalid" | "error";
      message: string;
      errors: Partial<Record<keyof ChampionshipFormValues, string>>;
      values: ChampionshipFormValues;
    }
  | { kind: "created"; championship: ChampionshipSummary };

export const EMPTY_CHAMPIONSHIP_FORM: ChampionshipFormValues = {
  name: "",
  description: "",
  startDate: "",
  endDate: "",
  location: "",
  timeZone: "America/Sao_Paulo",
};
