import type { ChampionshipFormValues } from "@/app/championships/new/action-types";
import type { ChampionshipFieldErrors } from "@/app/championships/new/validation";
import type { ChampionshipDetails } from "@/lib/api/championship-types";

export type ChampionshipEditState =
  | { kind: "idle"; values: ChampionshipFormValues }
  | {
      kind: "invalid" | "error" | "conflict";
      message: string;
      errors: ChampionshipFieldErrors;
      values: ChampionshipFormValues;
    }
  | {
      kind: "updated";
      values: ChampionshipFormValues;
      championship: ChampionshipDetails;
    };

export function editFormValues(
  championship: ChampionshipDetails,
): ChampionshipFormValues {
  return {
    name: championship.name,
    description: championship.description ?? "",
    startDate: championship.startDate ?? "",
    endDate: championship.endDate ?? "",
    location: championship.location ?? "",
    timeZone: championship.timeZone,
  };
}
