export type RosterItem = {
  membershipId: string;
  athleteId: string;
  fullName: string;
  shirtNumber: number | null;
  associatedAt: string;
  version: number;
};

export type RosterPage = {
  items: RosterItem[];
  nextCursor: string | null;
};

export type RosterMembership = {
  membershipId: string;
  athleteId: string;
  fullName?: string;
  shirtNumber: number | null;
  associatedAt: string;
  removedAt: string | null;
  version: number;
  championshipId?: string;
  categoryId?: string;
  teamId?: string;
};

export type VersionedRosterMembership = {
  membership: RosterMembership;
  etag: string;
};
