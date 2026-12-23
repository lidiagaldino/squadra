export type ChampionshipCategory = {
  id: string;
  championshipId: string;
  name: string;
  teamCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type ChampionshipCategoryPage = {
  items: ChampionshipCategory[];
  nextCursor: string | null;
};

export type VersionedChampionshipCategory = {
  category: ChampionshipCategory;
  etag: string;
};
