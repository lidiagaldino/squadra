export type AthleteAssociation = {
  categoryId: string;
  categoryName: string;
  teamId: string;
  teamName: string;
  shirtNumber: number | null;
};

export type ChampionshipAthleteListItem = {
  id: string;
  fullName: string;
  currentAssociations: AthleteAssociation[];
};

export type ChampionshipAthletePage = {
  items: ChampionshipAthleteListItem[];
  nextCursor: string | null;
};

export type ChampionshipAthlete = ChampionshipAthleteListItem & {
  championshipId: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  publicRosterAuthorized: boolean;
};

export type PotentialDuplicateAthlete = ChampionshipAthleteListItem;

export type VersionedChampionshipAthlete = {
  athlete: ChampionshipAthlete;
  etag: string;
};

export type PublicRosterAuthorizationResult = {
  athleteId: string;
  authorized: boolean;
  version: number;
  etag: string;
};
