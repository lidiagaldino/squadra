package br.com.squadra.resources.v1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.application.roster.RosterFailure;
import br.com.squadra.application.roster.command.RosterCommands;
import br.com.squadra.application.roster.query.RosterQueries;
import br.com.squadra.application.roster.query.model.CurrentAthleteAssociation;
import br.com.squadra.application.roster.query.model.RosterListItem;
import br.com.squadra.application.roster.query.model.RosterMembershipDetails;
import br.com.squadra.application.roster.query.model.RosterPage;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.roster.InvalidTeamRosterMembershipException;
import br.com.squadra.domain.roster.TeamRosterMembership;
import br.com.squadra.resources.http.IfMatchParser;
import br.com.squadra.resources.v1.athlete.response.PotentialDuplicateAthleteProblem;
import br.com.squadra.resources.v1.roster.resource.ChampionshipRosterResource;
import br.com.squadra.resources.v1.roster.response.RosterMembershipDetailsResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriBuilder;
import jakarta.ws.rs.core.UriInfo;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.StaleStateException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ChampionshipRosterResourceUnitTest {

  private static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z");
  private final UUID championshipId = UUID.randomUUID();
  private final UUID categoryId = UUID.randomUUID();
  private final UUID teamId = UUID.randomUUID();
  private final UUID otherTeamId = UUID.randomUUID();
  private final UUID athleteId = UUID.randomUUID();
  private final UUID membershipId = UUID.randomUUID();
  private final RosterCommands commands = mock(RosterCommands.class);
  private final RosterQueries queries = mock(RosterQueries.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipRosterResource resource =
      new ChampionshipRosterResource(commands, queries, identity, new ObjectMapper());

  @BeforeEach
  void setUp() {
    when(identity.isAnonymous()).thenReturn(false);
  }

  @Test
  void listsReadsCreatesUpdatesRemovesAndTransfersRosterMemberships() {
    TeamRosterMembership membership = membership(2, 8, null);
    UriInfo listUri = mock(UriInfo.class);
    when(listUri.getQueryParameters()).thenReturn(new jakarta.ws.rs.core.MultivaluedHashMap<>());
    when(queries.list(championshipId, categoryId, teamId, null, null, null))
        .thenReturn(Uni.createFrom().item(new RosterPage(List.of(item(membership)), null)));
    Response listed =
        resource
            .list(ids(championshipId), ids(categoryId), ids(teamId), null, null, null, listUri)
            .await()
            .indefinitely();
    assertEquals(200, listed.getStatus());
    assertEquals("no-store", listed.getHeaderString("Cache-Control"));

    when(queries.get(championshipId, categoryId, teamId, membershipId))
        .thenReturn(Uni.createFrom().item(new RosterMembershipDetails(membership, "Ágata Silva")));
    Response details =
        resource
            .get(ids(championshipId), ids(categoryId), ids(teamId), ids(membershipId))
            .await()
            .indefinitely();
    assertEquals(200, details.getStatus());
    assertEquals("\"2\"", details.getHeaderString("ETag"));
    assertEquals("Ágata Silva", ((RosterMembershipDetailsResponse) details.getEntity()).fullName());

    UriInfo createUri = mock(UriInfo.class);
    when(createUri.getBaseUriBuilder()).thenReturn(UriBuilder.fromUri("http://localhost/"));
    when(commands.add(championshipId, categoryId, teamId, athleteId, 8, "Cadastro"))
        .thenReturn(Uni.createFrom().item(membership));
    Response added =
        resource
            .add(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                "{\"athleteId\":\""
                    + athleteId
                    + "\",\"shirtNumber\":8,\"justification\":\"Cadastro\"}",
                createUri)
            .await()
            .indefinitely();
    assertEquals(201, added.getStatus());
    assertEquals("\"2\"", added.getHeaderString("ETag"));

    when(commands.createAndAdd(
            championshipId, categoryId, teamId, "Nova atleta", null, false, "Cadastro"))
        .thenReturn(Uni.createFrom().item(membership));
    Response created =
        resource
            .createAndAdd(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                "{\"fullName\":\"Nova atleta\",\"justification\":\"Cadastro\"}",
                createUri)
            .await()
            .indefinitely();
    assertEquals(201, created.getStatus());

    when(commands.update(
            championshipId,
            categoryId,
            teamId,
            membershipId,
            IfMatchParser.parse("\"2\""),
            true,
            10,
            "Atualização"))
        .thenReturn(Uni.createFrom().item(membership(3, 10, null)));
    Response updated =
        resource
            .update(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                ids(membershipId),
                "\"2\"",
                "{\"shirtNumber\":10,\"justification\":\"Atualização\"}")
            .await()
            .indefinitely();
    assertEquals(200, updated.getStatus());
    assertEquals("\"3\"", updated.getHeaderString("ETag"));

    TeamRosterMembership removed = membership(3, 8, NOW.plusSeconds(5));
    when(commands.remove(
            championshipId,
            categoryId,
            teamId,
            membershipId,
            IfMatchParser.parse("\"2\""),
            "Saída"))
        .thenReturn(Uni.createFrom().item(removed));
    assertEquals(
        200,
        resource
            .remove(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                ids(membershipId),
                "\"2\"",
                "{\"justification\":\"Saída\"}")
            .await()
            .indefinitely()
            .getStatus());

    when(commands.transfer(
            championshipId,
            categoryId,
            teamId,
            membershipId,
            IfMatchParser.parse("\"2\""),
            otherTeamId,
            12,
            "Transferência"))
        .thenReturn(Uni.createFrom().item(membershipForTeam(otherTeamId, 0, 12)));
    Response transferred =
        resource
            .transfer(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                ids(membershipId),
                "\"2\"",
                "{\"targetTeamId\":\""
                    + otherTeamId
                    + "\",\"shirtNumber\":12,\"justification\":\"Transferência\"}",
                createUri)
            .await()
            .indefinitely();
    assertEquals(201, transferred.getStatus());
    assertEquals("\"0\"", transferred.getHeaderString("ETag"));
  }

  @Test
  void buildsPotentialDuplicateProblemWithCandidateAssociations() {
    Athlete candidate = Athlete.create(athleteId, championshipId, "Ágata Silva", NOW);
    when(commands.createAndAdd(
            championshipId, categoryId, teamId, "Ágata Silva", null, false, "Cadastro"))
        .thenReturn(
            Uni.createFrom().failure(new PotentialDuplicateAthleteException(List.of(candidate))));
    when(queries.currentAssociations(championshipId, List.of(athleteId)))
        .thenReturn(
            Uni.createFrom()
                .item(
                    Map.of(
                        athleteId,
                        List.of(
                            new CurrentAthleteAssociation(
                                categoryId, "Aberta", teamId, "Águias", 8)))));
    Response response =
        resource
            .createAndAdd(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                "{\"fullName\":\"Ágata Silva\",\"justification\":\"Cadastro\"}",
                UriInfoMock.create())
            .await()
            .indefinitely();
    assertEquals(409, response.getStatus());
    assertEquals("application/problem+json", response.getMediaType().toString());
    assertInstanceOf(PotentialDuplicateAthleteProblem.class, response.getEntity());
  }

  @Test
  void rejectsAnonymousMalformedIdentifiersAndMalformedBodies() {
    when(identity.isAnonymous()).thenReturn(true);
    assertEquals(
        401,
        resource
            .list(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                null,
                null,
                null,
                UriInfoMock.create())
            .await()
            .indefinitely()
            .getStatus());
    when(identity.isAnonymous()).thenReturn(false);
    assertEquals(
        404,
        resource
            .list("bad", ids(categoryId), ids(teamId), null, null, null, UriInfoMock.create())
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        404,
        resource
            .get(ids(championshipId), ids(categoryId), ids(teamId), "bad")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .add(ids(championshipId), ids(categoryId), ids(teamId), "{", UriInfoMock.create())
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .add(ids(championshipId), ids(categoryId), ids(teamId), "[]", UriInfoMock.create())
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .createAndAdd(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                "{\"fullName\":12}",
                UriInfoMock.create())
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .update(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                ids(membershipId),
                null,
                "{\"shirtNumber\":\"8\"}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .remove(
                ids(championshipId), ids(categoryId), ids(teamId), ids(membershipId), null, "[]")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .transfer(
                ids(championshipId),
                ids(categoryId),
                ids(teamId),
                ids(membershipId),
                null,
                "{\"targetTeamId\":\"invalid\"}",
                UriInfoMock.create())
            .await()
            .indefinitely()
            .getStatus());
  }

  @Test
  void mapsAuthorizationPreconditionsConflictsValidationAndUnexpectedFailures() {
    assertStatus(new LocalIdentityNotProvisionedException(), 404);
    assertStatus(new ChampionshipNotFoundException(), 404);
    assertStatus(new RosterFailure(RosterFailure.Code.NOT_FOUND), 404);
    assertStatus(new InsufficientChampionshipPermissionException(), 403);
    assertStatus(new MissingMembershipPreconditionException(), 428);
    assertStatus(new InvalidMembershipPreconditionException(), 400);
    assertStatus(new RosterFailure(RosterFailure.Code.VERSION_STALE), 412);
    assertStatus(new jakarta.persistence.OptimisticLockException("stale"), 412);
    assertStatus(new IllegalStateException("outer", new StaleStateException("stale")), 412);
    assertStatus(new RosterFailure(RosterFailure.Code.ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY), 409);
    assertStatus(new RosterFailure(RosterFailure.Code.SHIRT_NUMBER_ALREADY_ASSIGNED), 409);
    assertStatus(new RosterFailure(RosterFailure.Code.MEMBERSHIP_INACTIVE), 409);
    assertStatus(new RosterFailure(RosterFailure.Code.INVALID_TRANSFER_TARGET), 409);
    assertStatus(new RosterFailure(RosterFailure.Code.INVALID_SHIRT_NUMBER), 400);
    assertStatus(new RosterFailure(RosterFailure.Code.INVALID_JUSTIFICATION), 400);
    assertStatus(new RosterFailure(RosterFailure.Code.INVALID_QUERY), 400);
    assertStatus(new RosterFailure(RosterFailure.Code.INVALID_PAGE_SIZE), 400);
    assertStatus(new RosterFailure(RosterFailure.Code.INVALID_CURSOR), 400);
    assertStatus(new InvalidTeamRosterMembershipException(), 400);
    assertStatus(new br.com.squadra.domain.athlete.InvalidAthleteException(), 400);
    assertStatus(new IllegalArgumentException("invalid"), 400);
    assertStatus(new IllegalStateException("unexpected"), 500);
  }

  private void assertStatus(Throwable failure, int expected) {
    when(queries.get(championshipId, categoryId, teamId, membershipId))
        .thenReturn(Uni.createFrom().failure(failure));
    Response response =
        resource
            .get(ids(championshipId), ids(categoryId), ids(teamId), ids(membershipId))
            .await()
            .indefinitely();
    assertEquals(expected, response.getStatus());
    if (expected >= 400)
      assertEquals("application/problem+json", response.getMediaType().toString());
  }

  private String ids(UUID id) {
    return id.toString();
  }

  private RosterListItem item(TeamRosterMembership membership) {
    return new RosterListItem(membership, "Ágata Silva", "ágata silva");
  }

  private TeamRosterMembership membership(long version, Integer shirtNumber, Instant removedAt) {
    return membershipForTeam(teamId, version, shirtNumber, removedAt);
  }

  private TeamRosterMembership membershipForTeam(
      UUID requestedTeam, long version, Integer shirtNumber) {
    return membershipForTeam(requestedTeam, version, shirtNumber, null);
  }

  private TeamRosterMembership membershipForTeam(
      UUID requestedTeam, long version, Integer shirtNumber, Instant removedAt) {
    return new TeamRosterMembership(
        membershipId,
        championshipId,
        categoryId,
        requestedTeam,
        athleteId,
        shirtNumber,
        NOW,
        removedAt,
        version);
  }

  private static final class UriInfoMock {
    private static UriInfo create() {
      UriInfo uriInfo = mock(UriInfo.class);
      when(uriInfo.getQueryParameters()).thenReturn(new jakarta.ws.rs.core.MultivaluedHashMap<>());
      when(uriInfo.getBaseUriBuilder()).thenReturn(UriBuilder.fromUri("http://localhost/"));
      return uriInfo;
    }
  }
}
