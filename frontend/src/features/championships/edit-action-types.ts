import type { ChampionshipFormValues } from "@/features/championships/action-types";
import type { ChampionshipDetails } from "@/features/championships/types";
import type { ChampionshipFieldErrors } from "@/features/championships/validation";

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
