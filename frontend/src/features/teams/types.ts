export type ChampionshipTeam = {
  id: string;
  championshipId: string;
  categoryId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type ChampionshipTeamPage = {
  items: ChampionshipTeam[];
  nextCursor: string | null;
};

export type VersionedChampionshipTeam = {
  team: ChampionshipTeam;
  etag: string;
};
