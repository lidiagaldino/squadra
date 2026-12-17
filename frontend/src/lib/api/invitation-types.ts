export type InvitationStatus =
  | "PENDING"
  | "ACCEPTED"
  | "DECLINED"
  | "REVOKED"
  | "REPLACED"
  | "EXPIRED";

export type ReceivedInvitation = {
  id: string;
  championshipId: string;
  championshipName: string;
  status: InvitationStatus;
  createdAt: string;
  expiresAt: string;
};

export type ReceivedInvitationPage = {
  items: ReceivedInvitation[];
  nextCursor: string | null;
};

export type InvitationListResult =
  | { kind: "loaded"; page: ReceivedInvitationPage }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

export type InvitationActionResult =
  | { kind: "accepted"; championshipId: string }
  | { kind: "declined" }
  | { kind: "unauthenticated" }
  | { kind: "not-found" }
  | { kind: "conflict" }
  | { kind: "unavailable" };
