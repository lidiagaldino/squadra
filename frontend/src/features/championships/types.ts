export type ChampionshipListItem = {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  location: string | null;
  status: "DRAFT";
  isPublished: false;
  membershipRole: "OWNER" | "COLLABORATOR";
};

export type ChampionshipPermission =
  | "READ_CHAMPIONSHIP"
  | "EDIT_CHAMPIONSHIP"
  | "MANAGE_CATEGORIES"
  | "MANAGE_TEAMS"
  | "MANAGE_ATHLETES";

export type ChampionshipPage = {
  items: ChampionshipListItem[];
  nextCursor: string | null;
};

export type ChampionshipDetails = ChampionshipListItem & {
  description: string | null;
  timeZone: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  effectivePermissions: ChampionshipPermission[];
};

export type ChampionshipEditableFields = {
  name: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  location: string | null;
  timeZone: string;
};

export type ChampionshipListResult =
  | { kind: "loaded"; page: ChampionshipPage }
  | { kind: "unauthenticated" }
  | { kind: "not-found" }
  | { kind: "unavailable" };
