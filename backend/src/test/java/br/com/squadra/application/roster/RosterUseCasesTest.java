package br.com.squadra.application.roster;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.championship.port.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.roster.command.RosterCommands;
import br.com.squadra.application.roster.port.RosterRepository;
import br.com.squadra.application.roster.query.RosterQueries;
import br.com.squadra.application.roster.query.model.RosterCursor;
import br.com.squadra.application.roster.query.model.RosterListItem;
import br.com.squadra.application.roster.query.model.RosterPage;
import br.com.squadra.application.team.port.TeamRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.roster.TeamRosterMembership;
import br.com.squadra.domain.team.Team;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class RosterUseCasesTest {

  private static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z");
  private final UUID championshipId = UUID.randomUUID();
  private final UUID categoryId = UUID.randomUUID();
  private final UUID teamId = UUID.randomUUID();
  private final UUID otherTeamId = UUID.randomUUID();
  private final UUID athleteId = UUID.randomUUID();
  private final UUID membershipId = UUID.randomUUID();
  private final UUID ownerId = UUID.randomUUID();
  private final UUID collaboratorId = UUID.randomUUID();
  private final CurrentIdentityProvider identities = mock(CurrentIdentityProvider.class);
  private final UserRepository users = mock(UserRepository.class);
  private final ChampionshipMemberRepository members = mock(ChampionshipMemberRepository.class);
  private final ChampionshipMemberPermissionRepository permissions =
      mock(ChampionshipMemberPermissionRepository.class);
  private final AthleteRepository athletes = mock(AthleteRepository.class);
  private final TeamRepository teams = mock(TeamRepository.class);
  private final RosterRepository rosters = mock(RosterRepository.class);
  private final BusinessAuditEventRepository audit = mock(BusinessAuditEventRepository.class);
  private final ReactiveUnitOfWork unitOfWork = new DirectUnitOfWork();
  private final RosterAuthorization authorization =
      new RosterAuthorization(identities, users, members, permissions);
  private final RosterCommands commands =
      new RosterCommands(
          authorization,
          athletes,
          teams,
          rosters,
          audit,
          unitOfWork,
          Clock.fixed(NOW, ZoneOffset.UTC));
  private final RosterQueries queries =
      new RosterQueries(authorization, athletes, teams, rosters, unitOfWork);

  @BeforeEach
  void setUp() {
    when(identities.currentIdentity())
        .thenReturn(new AuthenticatedIdentity("https://issuer.test", "owner", null, null));
    identity(ownerId, "owner");
    identity(collaboratorId, "collaborator");
    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.OWNER))));
    when(members.findByChampionshipAndUser(championshipId, collaboratorId))
        .thenReturn(
            Uni.createFrom()
                .item(Optional.of(member(collaboratorId, MembershipRole.COLLABORATOR))));
    when(permissions.findForMember(any(), any())).thenReturn(Uni.createFrom().item(Set.of()));
    when(athletes.findByChampionshipAndId(championshipId, athleteId, false))
        .thenReturn(Uni.createFrom().item(Optional.of(athlete())));
    when(athletes.findByChampionshipAndId(championshipId, athleteId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(athlete())));
    when(athletes.findEquivalentName(any(), any(), any()))
        .thenReturn(Uni.createFrom().item(List.of()));
    when(athletes.lockCanonicalName(any(), any())).thenReturn(Uni.createFrom().voidItem());
    when(athletes.insert(any())).thenReturn(Uni.createFrom().voidItem());
    when(teams.findByChampionshipCategoryAndId(any(), any(), any(), any(Boolean.class)))
        .thenAnswer(invocation -> {
          UUID requestedTeam = invocation.getArgument(2);
          return Uni.createFrom().item(Optional.of(team(requestedTeam)));
        });
    when(rosters.findByScope(championshipId, categoryId, teamId, membershipId, false))
        .thenReturn(Uni.createFrom().item(Optional.of(membership())));
    when(rosters.findByScope(championshipId, categoryId, teamId, membershipId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(membership())));
    when(rosters.findActiveByAthleteAndCategory(any(), any(), any()))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    when(rosters.insert(any())).thenReturn(Uni.createFrom().voidItem());
    when(rosters.update(any(), anyLong()))
        .thenAnswer(invocation -> {
          TeamRosterMembership changed = invocation.getArgument(0);
          long expectedVersion = invocation.getArgument(1);
          return Uni.createFrom().item(withVersion(changed, expectedVersion + 1));
        });
    when(rosters.list(any(), any(), any(), any(Integer.class), any(), any()))
        .thenReturn(Uni.createFrom().item(List.of(listItem("Ágata Silva"))));
    when(rosters.currentAssociationsByAthleteIds(any(), any()))
        .thenReturn(Uni.createFrom().item(Map.of()));
    when(audit.append(any())).thenReturn(Uni.createFrom().voidItem());
  }

  @Test
  void listsReadsAndReturnsCurrentAssociationsWithinMembershipScope() {
    RosterPage page =
        queries.list(championshipId, categoryId, teamId, null, null, null).await().indefinitely();
    assertEquals(1, page.items().size());
    assertEquals("Ágata Silva", page.items().getFirst().athleteName());
    assertEquals(
        "Ágata Silva",
        queries
            .get(championshipId, categoryId, teamId, membershipId)
            .await()
            .indefinitely()
            .athleteName());
    assertEquals(
        Map.of(),
        queries.currentAssociations(championshipId, List.of(athleteId)).await().indefinitely());
    verify(rosters)
        .list(
            eq(championshipId),
            eq(categoryId),
            eq(teamId),
            eq(21),
            eq(Optional.empty()),
            eq(Optional.empty()));

    when(rosters.list(any(), any(), any(), eq(2), any(), any()))
        .thenReturn(Uni.createFrom().item(List.of(listItem("Ágata Silva"), listItem("Bárbara"))));
    RosterPage paged =
        queries.list(championshipId, categoryId, teamId, 1, null, " ÁGATA ").await().indefinitely();
    assertEquals(1, paged.items().size());
    assertTrue(paged.nextCursor() != null);
    assertEquals(
        "ágata silva",
        RosterCursor.decode(paged.nextCursor(), championshipId, categoryId, teamId, "ágata")
            .canonicalName());
    assertThrows(
        RosterFailure.class,
        () ->
            queries
                .list(championshipId, categoryId, teamId, 1, "bad", null)
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            queries.list(championshipId, categoryId, teamId, 0, null, null).await().indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            queries
                .list(championshipId, categoryId, teamId, 101, null, null)
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            queries.list(championshipId, categoryId, teamId, 20, null, " ").await().indefinitely());
    when(rosters.findByScope(championshipId, categoryId, teamId, membershipId, false))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        RosterFailure.class,
        () -> queries.get(championshipId, categoryId, teamId, membershipId).await().indefinitely());
    assertEquals(
        Map.of(), queries.currentAssociations(championshipId, List.of()).await().indefinitely());
  }

  @Test
  void addsExistingAthleteAndValidatesAssociationAndAuditInputs() {
    TeamRosterMembership created =
        commands
            .add(championshipId, categoryId, teamId, athleteId, 0, " inscrição ")
            .await()
            .indefinitely();
    assertEquals(0, created.shirtNumber());
    verify(rosters).insert(created);
    verify(audit).append(any(BusinessAuditEvent.class));

    when(rosters.findActiveByAthleteAndCategory(championshipId, athleteId, categoryId))
        .thenReturn(Uni.createFrom().item(Optional.of(membership())));
    assertEquals(
        RosterFailure.Code.ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY,
        assertThrows(
                RosterFailure.class,
                () ->
                    commands
                        .add(championshipId, categoryId, teamId, athleteId, 4, "reason")
                        .await()
                        .indefinitely())
            .code());
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .add(championshipId, categoryId, teamId, athleteId, 100, "reason")
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .add(championshipId, categoryId, teamId, athleteId, null, " ")
                .await()
                .indefinitely());
    when(athletes.findByChampionshipAndId(championshipId, athleteId, true))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .add(championshipId, categoryId, teamId, athleteId, null, "reason")
                .await()
                .indefinitely());
  }

  @Test
  void createsAthleteWithAssociationAndRequiresExplicitDuplicateConfirmation() {
    TeamRosterMembership created =
        commands
            .createAndAdd(
                championshipId, categoryId, teamId, "  Ágata   Silva ", 99, false, "Cadastro")
            .await()
            .indefinitely();
    assertEquals(99, created.shirtNumber());
    verify(athletes).lockCanonicalName(championshipId, "ágata silva");
    verify(audit, org.mockito.Mockito.times(2)).append(any(BusinessAuditEvent.class));

    Athlete existing = athlete();
    when(athletes.findEquivalentName(championshipId, "ágata silva", Optional.empty()))
        .thenReturn(Uni.createFrom().item(List.of(existing)));
    assertThrows(
        PotentialDuplicateAthleteException.class,
        () ->
            commands
                .createAndAdd(
                    championshipId, categoryId, teamId, "Ágata Silva", null, false, "Cadastro")
                .await()
                .indefinitely());
    TeamRosterMembership homonym =
        commands
            .createAndAdd(championshipId, categoryId, teamId, "Ágata Silva", null, true, "Homônima")
            .await()
            .indefinitely();
    assertEquals(teamId, homonym.teamId());
    assertThrows(
        br.com.squadra.domain.athlete.InvalidAthleteException.class,
        () ->
            commands
                .createAndAdd(championshipId, categoryId, teamId, "A", null, false, "Cadastro")
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .createAndAdd(
                    championshipId, categoryId, teamId, "Nome válido", 100, false, "Cadastro")
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .createAndAdd(championshipId, categoryId, teamId, "Nome válido", null, false, null)
                .await()
                .indefinitely());
  }

  @Test
  void updatesNoOpsAndRemovesHistoricalMembershipsWithPreconditions() {
    TeamRosterMembership changed =
        commands
            .update(
                championshipId,
                categoryId,
                teamId,
                membershipId,
                MembershipVersionPrecondition.present(0),
                true,
                12,
                "Ajuste")
            .await()
            .indefinitely();
    assertEquals(12, changed.shirtNumber());
    assertEquals(1, changed.version());
    TeamRosterMembership noOp =
        commands
            .update(
                championshipId,
                categoryId,
                teamId,
                membershipId,
                MembershipVersionPrecondition.present(0),
                false,
                null,
                null)
            .await()
            .indefinitely();
    assertEquals(0, noOp.version());
    assertThrows(
        br.com.squadra.application.championship.MissingMembershipPreconditionException.class,
        () ->
            commands
                .update(championshipId, categoryId, teamId, membershipId, null, true, 5, "x")
                .await()
                .indefinitely());
    assertThrows(
        br.com.squadra.application.championship.InvalidMembershipPreconditionException.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.malformed(),
                    true,
                    5,
                    "x")
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(4),
                    true,
                    5,
                    "x")
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    true,
                    100,
                    "x")
                .await()
                .indefinitely());
    TeamRosterMembership removed =
        commands
            .remove(
                championshipId,
                categoryId,
                teamId,
                membershipId,
                MembershipVersionPrecondition.present(0),
                "Saída")
            .await()
            .indefinitely();
    assertFalse(removed.active());
    assertEquals(1, removed.version());
    verify(audit, org.mockito.Mockito.times(2)).append(any(BusinessAuditEvent.class));
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .remove(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    " ")
                .await()
                .indefinitely());
    when(rosters.findByScope(championshipId, categoryId, teamId, membershipId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(membership().remove(NOW))));
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .remove(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    "reason")
                .await()
                .indefinitely());
  }

  @Test
  void transfersAtomicallyAndRejectsInvalidSourceTargetAndDestination() {
    TeamRosterMembership moved =
        commands
            .transfer(
                championshipId,
                categoryId,
                teamId,
                membershipId,
                MembershipVersionPrecondition.present(0),
                otherTeamId,
                7,
                "Transferência")
            .await()
            .indefinitely();
    assertEquals(otherTeamId, moved.teamId());
    assertEquals(7, moved.shirtNumber());
    verify(rosters).insert(moved);
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .transfer(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    teamId,
                    null,
                    "reason")
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .transfer(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    otherTeamId,
                    100,
                    "reason")
                .await()
                .indefinitely());
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .transfer(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    otherTeamId,
                    null,
                    " ")
                .await()
                .indefinitely());
    when(teams.findByChampionshipCategoryAndId(championshipId, categoryId, otherTeamId, false))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .transfer(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    otherTeamId,
                    null,
                    "reason")
                .await()
                .indefinitely());
    when(rosters.findByScope(championshipId, categoryId, teamId, membershipId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(membership().remove(NOW))));
    assertThrows(
        RosterFailure.class,
        () ->
            commands
                .transfer(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    otherTeamId,
                    null,
                    "reason")
                .await()
                .indefinitely());
  }

  @Test
  void enforcesPersistedMembershipAndPermissionBeforeResourceLookup() {
    useCollaborator();
    assertThrows(
        InsufficientChampionshipPermissionException.class,
        () ->
            commands
                .add(championshipId, categoryId, teamId, athleteId, null, "reason")
                .await()
                .indefinitely());
    verify(rosters, never()).findByScope(any(), any(), any(), any(), eq(true));
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.MANAGE_ATHLETES)));
    assertTrue(
        commands
            .add(championshipId, categoryId, teamId, athleteId, null, "reason")
            .await()
            .indefinitely()
            .active());
    when(members.findByChampionshipAndUser(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        ChampionshipNotFoundException.class,
        () ->
            queries
                .list(championshipId, categoryId, teamId, null, null, null)
                .await()
                .indefinitely());
    when(users.findByIssuerAndSubject("https://issuer.test", "collaborator"))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        LocalIdentityNotProvisionedException.class,
        () ->
            queries
                .list(championshipId, categoryId, teamId, null, null, null)
                .await()
                .indefinitely());
  }

  @Test
  void failedAuditOperationsPropagateFailureAndDoNotReturnSuccess() {
    when(audit.append(any()))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("audit")));
    assertThrows(
        IllegalStateException.class,
        () ->
            commands
                .add(championshipId, categoryId, teamId, athleteId, null, "reason")
                .await()
                .indefinitely());
    clearInvocations(audit);
    assertThrows(
        IllegalStateException.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    teamId,
                    membershipId,
                    MembershipVersionPrecondition.present(0),
                    true,
                    9,
                    "reason")
                .await()
                .indefinitely());
    verify(audit).append(any(BusinessAuditEvent.class));
  }

  private void identity(UUID userId, String subject) {
    when(users.findByIssuerAndSubject("https://issuer.test", subject))
        .thenReturn(
            Uni.createFrom()
                .item(
                    Optional.of(
                        new User(userId, "https://issuer.test", subject, null, null, NOW))));
  }

  private void useCollaborator() {
    when(identities.currentIdentity())
        .thenReturn(new AuthenticatedIdentity("https://issuer.test", "collaborator", null, null));
  }

  private ChampionshipMember member(UUID id, MembershipRole role) {
    return new ChampionshipMember(championshipId, id, role, NOW, NOW, 0);
  }

  private Athlete athlete() {
    return Athlete.create(athleteId, championshipId, "Ágata Silva", NOW);
  }

  private Team team(UUID id) {
    return Team.create(id, championshipId, categoryId, "Águias", NOW);
  }

  private TeamRosterMembership membership() {
    return TeamRosterMembership.associate(
        membershipId, championshipId, categoryId, teamId, athleteId, 8, NOW);
  }

  private TeamRosterMembership withVersion(TeamRosterMembership changed, long version) {
    return new TeamRosterMembership(
        changed.id(),
        changed.championshipId(),
        changed.categoryId(),
        changed.teamId(),
        changed.athleteId(),
        changed.shirtNumber(),
        changed.associatedAt(),
        changed.removedAt(),
        version);
  }

  private RosterListItem listItem(String name) {
    return new RosterListItem(membership(), name, name.toLowerCase());
  }

  private static final class DirectUnitOfWork implements ReactiveUnitOfWork {
    @Override
    public <T> Uni<T> withSession(Supplier<Uni<T>> work) {
      return work.get();
    }

    @Override
    public <T> Uni<T> withTransaction(Supplier<Uni<T>> work) {
      return work.get();
    }
  }
}
