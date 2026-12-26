export type ChampionshipMemberRole = "OWNER" | "COLLABORATOR";
export type ChampionshipMemberPermission =
  | "EDIT_CHAMPIONSHIP"
  | "MANAGE_CATEGORIES"
  | "MANAGE_TEAMS"
  | "MANAGE_ATHLETES";
export type EffectiveMemberPermission =
  | "READ_CHAMPIONSHIP"
  | "EDIT_CHAMPIONSHIP"
  | "MANAGE_CATEGORIES"
  | "MANAGE_TEAMS"
  | "MANAGE_ATHLETES";

export type ChampionshipMember = {
  userId: string;
  role: ChampionshipMemberRole;
  permissions: ChampionshipMemberPermission[];
  effectivePermissions: EffectiveMemberPermission[];
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type ChampionshipMemberPage = {
  items: ChampionshipMember[];
  nextCursor: string | null;
};

export type VersionedChampionshipMember = {
  member: ChampionshipMember;
  etag: string;
};

export type SentChampionshipInvitation = {
  id: string;
  championshipId: string;
  recipientUserId: string;
  status:
    | "PENDING"
    | "ACCEPTED"
    | "DECLINED"
    | "REVOKED"
    | "REPLACED"
    | "EXPIRED";
  createdAt: string;
  expiresAt: string;
};

export type SentChampionshipInvitationPage = {
  items: SentChampionshipInvitation[];
  nextCursor: string | null;
};
