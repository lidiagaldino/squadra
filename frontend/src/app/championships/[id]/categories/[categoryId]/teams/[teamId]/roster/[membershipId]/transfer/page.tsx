import { RosterMembershipPage } from "@/features/rosters/components/roster-membership-page";

export default function TransferRosterMembershipPage({
  params,
}: {
  params: Promise<{
    id: string;
    categoryId: string;
    teamId: string;
    membershipId: string;
  }>;
}) {
  return <RosterMembershipPage mode="transfer" params={params} />;
}
