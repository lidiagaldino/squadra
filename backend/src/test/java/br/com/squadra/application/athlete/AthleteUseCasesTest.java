package br.com.squadra.application.athlete;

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
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.athlete.command.ChangeAthletePublicDisclosure;
import br.com.squadra.application.athlete.command.RegisterAthlete;
import br.com.squadra.application.athlete.command.RemoveAthlete;
import br.com.squadra.application.athlete.command.UpdateAthlete;
import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.athlete.query.GetChampionshipAthlete;
import br.com.squadra.application.athlete.query.ListChampionshipAthletes;
import br.com.squadra.application.athlete.query.model.AthleteCursor;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.championship.port.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class AthleteUseCasesTest {

  private static final Instant NOW = Instant.parse("2026-12-20T12:00:00Z");
  private final UUID championshipId = UUID.randomUUID();
  private final UUID ownerId = UUID.randomUUID();
  private final UUID collaboratorId = UUID.randomUUID();
  private final UUID athleteId = UUID.randomUUID();
  private final CurrentIdentityProvider identities = mock(CurrentIdentityProvider.class);
  private final UserRepository users = mock(UserRepository.class);
  private final ChampionshipMemberRepository members = mock(ChampionshipMemberRepository.class);
  private final ChampionshipMemberPermissionRepository permissions =
      mock(ChampionshipMemberPermissionRepository.class);
  private final AthleteRepository athletes = mock(AthleteRepository.class);
  private final BusinessAuditEventRepository audit = mock(BusinessAuditEventRepository.class);
  private final ReactiveUnitOfWork unitOfWork =
      new ReactiveUnitOfWork() {
        @Override
        public <T> Uni<T> withSession(Supplier<Uni<T>> work) {
          return work.get();
        }

        @Override
        public <T> Uni<T> withTransaction(Supplier<Uni<T>> work) {
          return work.get();
        }
      };
  private final AthleteAuthorization authorization =
      new AthleteAuthorization(identities, users, members, permissions);
  private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
  private final ListChampionshipAthletes listAthletes =
      new ListChampionshipAthletes(authorization, athletes, unitOfWork);
  private final GetChampionshipAthlete getAthlete =
      new GetChampionshipAthlete(authorization, athletes, unitOfWork);
  private final RegisterAthlete registerAthlete =
      new RegisterAthlete(authorization, athletes, audit, unitOfWork, clock);
  private final UpdateAthlete updateAthlete =
      new UpdateAthlete(authorization, athletes, audit, unitOfWork, clock);
  private final RemoveAthlete removeAthlete =
      new RemoveAthlete(authorization, athletes, audit, unitOfWork, clock);
  private final ChangeAthletePublicDisclosure changeDisclosure =
      new ChangeAthletePublicDisclosure(authorization, athletes, audit, unitOfWork, clock);

  @BeforeEach
  void setUp() {
    when(identities.currentIdentity())
        .thenReturn(new AuthenticatedIdentity("https://issuer.test", "owner", null, null));
    when(users.findByIssuerAndSubject("https://issuer.test", "owner"))
        .thenReturn(Uni.createFrom().item(Optional.of(user(ownerId, "owner"))));
    when(users.findByIssuerAndSubject("https://issuer.test", "collaborator"))
        .thenReturn(Uni.createFrom().item(Optional.of(user(collaboratorId, "collaborator"))));
    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.OWNER))));
    when(members.findByChampionshipAndUser(championshipId, collaboratorId))
        .thenReturn(
            Uni.createFrom()
                .item(Optional.of(member(collaboratorId, MembershipRole.COLLABORATOR))));
    when(permissions.findForMember(any(), any())).thenReturn(Uni.createFrom().item(Set.of()));
    when(athletes.list(any(), any(Integer.class), any(), any()))
        .thenReturn(Uni.createFrom().item(List.of()));
    when(athletes.findByChampionshipAndId(championshipId, athleteId, false))
        .thenReturn(Uni.createFrom().item(Optional.of(athlete("Ana Souza", 0))));
    when(athletes.findByChampionshipAndId(championshipId, athleteId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(athlete("Ana Souza", 0))));
    when(athletes.findEquivalentName(any(), any(), any()))
        .thenReturn(Uni.createFrom().item(List.of()));
    when(athletes.lockCanonicalName(any(), any())).thenReturn(Uni.createFrom().voidItem());
    when(athletes.insert(any())).thenReturn(Uni.createFrom().voidItem());
    when(athletes.update(any(), anyLong()))
        .thenAnswer(invocation -> {
          Athlete changed = invocation.getArgument(0, Athlete.class);
          return Uni.createFrom().item(changed.withVersion(changed.version() + 1));
        });
    when(athletes.delete(any(), anyLong())).thenReturn(Uni.createFrom().voidItem());
    when(audit.append(any())).thenReturn(Uni.createFrom().voidItem());
  }

  @Test
  void readsWithinMembershipScopeAndValidatesCursorAndPageSize() {
    Athlete first = athlete("Ana Souza", 0);
    Athlete second = Athlete.create(UUID.randomUUID(), championshipId, "Beatriz Lima", NOW);
    when(athletes.list(championshipId, 2, Optional.empty(), Optional.empty()))
        .thenReturn(Uni.createFrom().item(List.of(first, second)));
    var page = listAthletes.execute(championshipId, 1, null, null).await().indefinitely();
    assertEquals(List.of(first), page.items());
    assertEquals(
        AthleteCursor.encode(championshipId, null, first.canonicalName(), first.id()),
        page.nextCursor());
    assertEquals(first, getAthlete.execute(championshipId, athleteId).await().indefinitely());
    assertThrows(
        AthleteFailure.class,
        () -> listAthletes.execute(championshipId, 101, null, null).await().indefinitely());
    assertThrows(
        AthleteFailure.class,
        () -> listAthletes.execute(championshipId, 20, "broken", null).await().indefinitely());
    assertThrows(
        AthleteFailure.class,
        () -> listAthletes.execute(championshipId, 20, null, " ").await().indefinitely());

    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        ChampionshipNotFoundException.class,
        () -> getAthlete.execute(championshipId, athleteId).await().indefinitely());
    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.OWNER))));
    when(users.findByIssuerAndSubject("https://issuer.test", "owner"))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        LocalIdentityNotProvisionedException.class,
        () -> listAthletes.execute(championshipId, null, null, null).await().indefinitely());
  }

  @Test
  void createsOnlyForOwnerOrManageAthletesAndRequiresDuplicateConfirmation() {
    Athlete created =
        registerAthlete
            .execute(championshipId, "  Ana   Souza ", false, "Cadastro")
            .await()
            .indefinitely();
    assertEquals("Ana Souza", created.fullName());
    verify(athletes).lockCanonicalName(championshipId, "ana souza");
    verify(athletes).insert(created);
    verify(audit).append(any(BusinessAuditEvent.class));

    Athlete equivalent = athlete("Ana Souza", 0);
    when(athletes.findEquivalentName(championshipId, "ana souza", Optional.empty()))
        .thenReturn(Uni.createFrom().item(List.of(equivalent)));
    assertThrows(
        PotentialDuplicateAthleteException.class,
        () ->
            registerAthlete
                .execute(championshipId, "ANA  SOUZA", false, "Cadastro")
                .await()
                .indefinitely());
    assertEquals(
        "ANA SOUZA",
        registerAthlete
            .execute(championshipId, "ANA  SOUZA", true, "Homônima confirmada")
            .await()
            .indefinitely()
            .fullName());

    clearInvocations(athletes, audit);
    useCollaborator();
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.MANAGE_ATHLETES)));
    assertEquals(
        "Nova atleta",
        registerAthlete
            .execute(championshipId, "Nova atleta", false, "Cadastro")
            .await()
            .indefinitely()
            .fullName());
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(
            Uni.createFrom()
                .item(
                    Set.of(
                        MembershipPermission.MANAGE_TEAMS,
                        MembershipPermission.EDIT_CHAMPIONSHIP)));
    assertThrows(
        InsufficientChampionshipPermissionException.class,
        () ->
            registerAthlete
                .execute(championshipId, "Negada", false, "Cadastro")
                .await()
                .indefinitely());
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.MANAGE_ATHLETES)));
    assertThrows(
        AthleteFailure.class,
        () ->
            registerAthlete
                .execute(championshipId, "Atleta válida", false, " ")
                .await()
                .indefinitely());
    assertThrows(
        AthleteFailure.class,
        () ->
            registerAthlete
                .execute(championshipId, "Atleta válida", false, "r".repeat(501))
                .await()
                .indefinitely());
  }

  @Test
  void updatesUseCommittedVersionAndDoNotAuditNoOps() {
    var updated =
        updateAthlete
            .execute(
                championshipId,
                athleteId,
                MembershipVersionPrecondition.present(0),
                "Ana Souza Lima",
                false,
                "Ajuste")
            .await()
            .indefinitely();
    assertEquals(1, updated.version());
    verify(athletes).update(any(Athlete.class), eq(0L));
    verify(audit).append(any(BusinessAuditEvent.class));

    when(athletes.findByChampionshipAndId(championshipId, athleteId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(athlete("Ana Souza", 2))));
    assertEquals(
        2,
        updateAthlete
            .execute(
                championshipId,
                athleteId,
                MembershipVersionPrecondition.present(2),
                " Ana   Souza ",
                false,
                null)
            .await()
            .indefinitely()
            .version());
    verify(audit, org.mockito.Mockito.times(1)).append(any(BusinessAuditEvent.class));
    assertThrows(
        br.com.squadra.application.championship.MissingMembershipPreconditionException.class,
        () ->
            updateAthlete
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.missing(),
                    "Outra",
                    false,
                    "Motivo")
                .await()
                .indefinitely());
    assertThrows(
        br.com.squadra.application.championship.InvalidMembershipPreconditionException.class,
        () ->
            updateAthlete
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.malformed(),
                    "Outra",
                    false,
                    "Motivo")
                .await()
                .indefinitely());
    assertThrows(
        AthleteFailure.class,
        () ->
            updateAthlete
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.present(1),
                    "Outra",
                    false,
                    "Motivo")
                .await()
                .indefinitely());
  }

  @Test
  void deletesAtomicallyWithAuditAndPropagatesFailures() {
    removeAthlete
        .execute(
            championshipId,
            athleteId,
            MembershipVersionPrecondition.present(0),
            "Cadastro duplicado")
        .await()
        .indefinitely();
    verify(athletes).delete(any(Athlete.class), eq(0L));
    verify(audit).append(any(BusinessAuditEvent.class));
    when(audit.append(any()))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("audit unavailable")));
    assertThrows(
        IllegalStateException.class,
        () ->
            removeAthlete
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.present(0),
                    "Remoção solicitada")
                .await()
                .indefinitely());
    assertThrows(
        AthleteFailure.class,
        () ->
            removeAthlete
                .execute(championshipId, athleteId, MembershipVersionPrecondition.present(0), " ")
                .await()
                .indefinitely());
    verify(athletes, org.mockito.Mockito.times(2)).delete(any(Athlete.class), eq(0L));
  }

  @Test
  void grantsAndRevokesPublicAuthorizationWithCommittedVersionsAndAudit() {
    Athlete granted =
        changeDisclosure
            .execute(
                championshipId,
                athleteId,
                MembershipVersionPrecondition.present(0),
                true,
                true,
                true,
                "Autorização de atleta adulta")
            .await()
            .indefinitely();
    assertTrue(granted.publicRosterAuthorized());
    assertEquals(1, granted.version());
    assertEquals(ownerId, granted.publicRosterAuthorizationChangedBy());
    assertEquals(NOW, granted.publicRosterAuthorizationChangedAt());

    when(athletes.findByChampionshipAndId(championshipId, athleteId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(granted)));
    Athlete revoked =
        changeDisclosure
            .execute(
                championshipId,
                athleteId,
                MembershipVersionPrecondition.present(1),
                false,
                false,
                false,
                "Autorização revogada")
            .await()
            .indefinitely();
    assertFalse(revoked.publicRosterAuthorized());
    assertEquals(2, revoked.version());
    assertEquals(ownerId, revoked.publicRosterAuthorizationChangedBy());
    assertEquals(NOW, revoked.publicRosterAuthorizationChangedAt());

    ArgumentCaptor<BusinessAuditEvent> events = ArgumentCaptor.forClass(BusinessAuditEvent.class);
    verify(audit, times(2)).append(events.capture());
    assertEquals(
        List.of(
            BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_GRANTED,
            BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_REVOKED),
        events.getAllValues().stream().map(BusinessAuditEvent::action).toList());
    assertEquals(
        Set.of("publicRosterAuthorized"), events.getAllValues().getFirst().changedFields());
  }

  @Test
  void noOpsDoNotRequireJustificationOrAttestationAndDoNotWriteAudit() {
    Athlete unchanged =
        changeDisclosure
            .execute(
                championshipId,
                athleteId,
                MembershipVersionPrecondition.present(0),
                false,
                false,
                false,
                null)
            .await()
            .indefinitely();

    assertFalse(unchanged.publicRosterAuthorized());
    assertEquals(0, unchanged.version());
    verify(athletes, never()).update(any(Athlete.class), anyLong());
    verify(audit, never()).append(any(BusinessAuditEvent.class));
  }

  @Test
  void validatesAdultAndAuthorizationAttestationsJustificationAndPreconditions() {
    assertThrows(
        AthleteFailure.class,
        () ->
            changeDisclosure
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.present(0),
                    true,
                    false,
                    true,
                    "Cadastro")
                .await()
                .indefinitely());
    assertThrows(
        AthleteFailure.class,
        () ->
            changeDisclosure
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.present(0),
                    true,
                    true,
                    false,
                    "Cadastro")
                .await()
                .indefinitely());
    assertThrows(
        AthleteFailure.class,
        () ->
            changeDisclosure
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.present(0),
                    true,
                    true,
                    true,
                    " ")
                .await()
                .indefinitely());
    assertThrows(
        AthleteFailure.class,
        () ->
            changeDisclosure
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.present(0),
                    true,
                    true,
                    true,
                    "r".repeat(501))
                .await()
                .indefinitely());
    assertThrows(
        br.com.squadra.application.championship.MissingMembershipPreconditionException.class,
        () ->
            changeDisclosure
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.missing(),
                    false,
                    false,
                    false,
                    null)
                .await()
                .indefinitely());
    assertThrows(
        br.com.squadra.application.championship.InvalidMembershipPreconditionException.class,
        () ->
            changeDisclosure
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.malformed(),
                    false,
                    false,
                    false,
                    null)
                .await()
                .indefinitely());
    assertThrows(
        AthleteFailure.class,
        () ->
            changeDisclosure
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.present(1),
                    false,
                    false,
                    false,
                    null)
                .await()
                .indefinitely());

    clearInvocations(athletes, audit);
    useCollaborator();
    assertThrows(
        InsufficientChampionshipPermissionException.class,
        () ->
            changeDisclosure
                .execute(
                    championshipId,
                    athleteId,
                    MembershipVersionPrecondition.malformed(),
                    true,
                    true,
                    true,
                    "Cadastro")
                .await()
                .indefinitely());
    verify(athletes, never()).findByChampionshipAndId(championshipId, athleteId, true);
    verify(audit, never()).append(any(BusinessAuditEvent.class));
  }

  private void useCollaborator() {
    when(identities.currentIdentity())
        .thenReturn(new AuthenticatedIdentity("https://issuer.test", "collaborator", null, null));
  }

  private User user(UUID id, String subject) {
    return new User(id, "https://issuer.test", subject, null, null, NOW);
  }

  private ChampionshipMember member(UUID id, MembershipRole role) {
    return new ChampionshipMember(championshipId, id, role, NOW, NOW, 0);
  }

  private Athlete athlete(String name, long version) {
    return new Athlete(
        athleteId, championshipId, name, Athlete.canonicalName(name), NOW, NOW, version);
  }
}
