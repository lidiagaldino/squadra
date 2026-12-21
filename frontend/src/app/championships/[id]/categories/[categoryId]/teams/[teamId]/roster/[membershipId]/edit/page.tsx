import { RosterMembershipPage } from "@/features/rosters/components/roster-membership-page";

export default function EditRosterMembershipPage({
  params,
}: {
  params: Promise<{
    id: string;
    categoryId: string;
    teamId: string;
    membershipId: string;
  }>;
}) {
  return <RosterMembershipPage mode="edit" params={params} />;
}
