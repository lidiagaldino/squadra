package br.com.squadra.resources.v1.athlete.resource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.athlete.command.ChangeAthletePublicDisclosure;
import br.com.squadra.application.athlete.command.RegisterAthlete;
import br.com.squadra.application.athlete.command.RemoveAthlete;
import br.com.squadra.application.athlete.command.UpdateAthlete;
import br.com.squadra.application.athlete.query.GetChampionshipAthlete;
import br.com.squadra.application.athlete.query.ListChampionshipAthletes;
import br.com.squadra.application.athlete.query.model.AthletePage;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.application.roster.query.RosterQueries;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.athlete.InvalidAthleteException;
import br.com.squadra.domain.athlete.InvalidAthleteQueryException;
import br.com.squadra.resources.http.IfMatchParser;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.athlete.response.AthletePublicAuthorizationResponse;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.MultivaluedHashMap;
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

class ChampionshipAthleteResourceUnitTest {

  private final UUID championshipId = UUID.randomUUID();
  private final UUID athleteId = UUID.randomUUID();
  private final ListChampionshipAthletes listAthletes = mock(ListChampionshipAthletes.class);
  private final GetChampionshipAthlete getAthlete = mock(GetChampionshipAthlete.class);
  private final RegisterAthlete registerAthlete = mock(RegisterAthlete.class);
  private final UpdateAthlete updateAthlete = mock(UpdateAthlete.class);
  private final RemoveAthlete removeAthlete = mock(RemoveAthlete.class);
  private final ChangeAthletePublicDisclosure changePublicDisclosure =
      mock(ChangeAthletePublicDisclosure.class);
  private final RosterQueries rosters = mock(RosterQueries.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipAthleteResource resource =
      new ChampionshipAthleteResource(
          listAthletes,
          getAthlete,
          registerAthlete,
          updateAthlete,
          removeAthlete,
          changePublicDisclosure,
          rosters,
          identity,
          new com.fasterxml.jackson.databind.ObjectMapper());

  @BeforeEach
  void setUp() {
    when(identity.isAnonymous()).thenReturn(false);
  }

  @Test
  void servesAthleteCrudResponsesWithCommittedEtagsAndNoStore() {
    Athlete athlete = athlete("Ana Souza", 3);
    when(rosters.currentAssociations(championshipId, List.of(athleteId)))
        .thenReturn(Uni.createFrom().item(Map.of()));
    var queryParams = new MultivaluedHashMap<String, String>();
    queryParams.add("q", "ana");
    UriInfo listUri = mock(UriInfo.class);
    when(listUri.getQueryParameters()).thenReturn(queryParams);
    when(listAthletes.execute(championshipId, null, null, "ana"))
        .thenReturn(Uni.createFrom().item(new AthletePage(List.of(athlete), null)));
    Response listed =
        resource.list(championshipId.toString(), null, null, "ana", listUri).await().indefinitely();
    assertEquals(200, listed.getStatus());
    assertEquals("no-store", listed.getHeaderString("Cache-Control"));

    UriInfo createUri = mock(UriInfo.class);
    when(createUri.getAbsolutePathBuilder())
        .thenReturn(UriBuilder.fromUri("http://localhost/api/v1/championships/athletes"));
    when(registerAthlete.execute(championshipId, "Ana Souza", false, "Cadastro manual"))
        .thenReturn(Uni.createFrom().item(athlete));
    Response created =
        resource
            .create(
                championshipId.toString(),
                "{\"fullName\":\"Ana Souza\",\"justification\":\"Cadastro manual\"}",
                createUri)
            .await()
            .indefinitely();
    assertEquals(201, created.getStatus());
    assertEquals("\"3\"", created.getHeaderString("ETag"));
    assertEquals("no-store", created.getHeaderString("Cache-Control"));

    when(getAthlete.execute(championshipId, athleteId)).thenReturn(Uni.createFrom().item(athlete));
    Response detail =
        resource.get(championshipId.toString(), athleteId.toString()).await().indefinitely();
    assertEquals(200, detail.getStatus());
    assertEquals("\"3\"", detail.getHeaderString("ETag"));

    when(updateAthlete.execute(
            org.mockito.ArgumentMatchers.eq(championshipId),
            org.mockito.ArgumentMatchers.eq(athleteId),
            argThat(precondition -> isVersion(precondition, 2)),
            org.mockito.ArgumentMatchers.eq("Ana Silva"),
            org.mockito.ArgumentMatchers.eq(false),
            org.mockito.ArgumentMatchers.eq("Correção cadastral")))
        .thenReturn(Uni.createFrom().item(athlete));
    Response updated =
        resource
            .update(
                championshipId.toString(),
                athleteId.toString(),
                "\"2\"",
                "{\"fullName\":\"Ana Silva\",\"justification\":\"Correção cadastral\"}")
            .await()
            .indefinitely();
    assertEquals(200, updated.getStatus());
    assertEquals("\"3\"", updated.getHeaderString("ETag"));

    when(removeAthlete.execute(
            org.mockito.ArgumentMatchers.eq(championshipId),
            org.mockito.ArgumentMatchers.eq(athleteId),
            argThat(precondition -> isVersion(precondition, 3)),
            org.mockito.ArgumentMatchers.eq("Remoção solicitada")))
        .thenReturn(Uni.createFrom().voidItem());
    Response removed =
        resource
            .remove(
                championshipId.toString(),
                athleteId.toString(),
                "\"3\"",
                "{\"justification\":\"Remoção solicitada\"}")
            .await()
            .indefinitely();
    assertEquals(204, removed.getStatus());
    assertEquals("no-store", removed.getHeaderString("Cache-Control"));
  }

  @Test
  void patchesPublicAuthorizationWithAttestationsAndCommittedEtag() {
    var actorId = UUID.randomUUID();
    Athlete authorized =
        new Athlete(
            athleteId,
            championshipId,
            "Ana Souza",
            "ana souza",
            Instant.parse("2026-12-18T12:00:00Z"),
            Instant.parse("2026-12-20T12:00:00Z"),
            3,
            true,
            actorId,
            Instant.parse("2026-12-20T12:00:00Z"));
    when(changePublicDisclosure.execute(
            org.mockito.ArgumentMatchers.eq(championshipId),
            org.mockito.ArgumentMatchers.eq(athleteId),
            argThat(precondition -> isVersion(precondition, 2)),
            org.mockito.ArgumentMatchers.eq(true),
            org.mockito.ArgumentMatchers.eq(true),
            org.mockito.ArgumentMatchers.eq(true),
            org.mockito.ArgumentMatchers.eq("Autorização obtida")))
        .thenReturn(Uni.createFrom().item(authorized));

    Response response =
        resource
            .updatePublicAuthorization(
                championshipId.toString(),
                athleteId.toString(),
                "\"2\"",
                "{\"authorized\":true,\"attestsAdultEligibility\":true,"
                    + "\"attestsAuthorizationObtained\":true,"
                    + "\"justification\":\"Autorização obtida\"}")
            .await()
            .indefinitely();
    assertEquals(200, response.getStatus());
    assertEquals("\"3\"", response.getHeaderString("ETag"));
    assertEquals("no-store", response.getHeaderString("Cache-Control"));
    assertEquals(
        athleteId, response.readEntity(AthletePublicAuthorizationResponse.class).athleteId());
    when(changePublicDisclosure.execute(
            org.mockito.ArgumentMatchers.eq(championshipId),
            org.mockito.ArgumentMatchers.eq(athleteId),
            argThat(precondition -> isVersion(precondition, 2)),
            org.mockito.ArgumentMatchers.eq(true),
            org.mockito.ArgumentMatchers.eq(false),
            org.mockito.ArgumentMatchers.eq(false),
            org.mockito.ArgumentMatchers.isNull()))
        .thenReturn(
            Uni.createFrom()
                .failure(
                    new AthleteFailure(
                        AthleteFailure.Code.INVALID_PUBLIC_AUTHORIZATION_ATTESTATION)));
    Response missingAttestation =
        resource
            .updatePublicAuthorization(
                championshipId.toString(), athleteId.toString(), "\"2\"", "{\"authorized\":true}")
            .await()
            .indefinitely();
    assertEquals(400, missingAttestation.getStatus());
    assertEquals(
        "PUBLIC_AUTHORIZATION_ATTESTATION_REQUIRED",
        missingAttestation.readEntity(ProblemDetails.class).code());
  }

  @Test
  void parsesMissingAndMalformedIfMatchBeforePassingPreconditionsToCommands() {
    when(updateAthlete.execute(
            org.mockito.ArgumentMatchers.eq(championshipId),
            org.mockito.ArgumentMatchers.eq(athleteId),
            argThat(precondition ->
                precondition.state() == MembershipVersionPrecondition.State.MISSING),
            org.mockito.ArgumentMatchers.eq("Ana Silva"),
            org.mockito.ArgumentMatchers.eq(false),
            org.mockito.ArgumentMatchers.eq("Correção")))
        .thenReturn(Uni.createFrom().failure(new MissingMembershipPreconditionException()));
    Response missing =
        resource
            .update(
                championshipId.toString(),
                athleteId.toString(),
                null,
                "{\"fullName\":\"Ana Silva\",\"justification\":\"Correção\"}")
            .await()
            .indefinitely();
    assertEquals(428, missing.getStatus());

    when(updateAthlete.execute(
            org.mockito.ArgumentMatchers.eq(championshipId),
            org.mockito.ArgumentMatchers.eq(athleteId),
            argThat(precondition ->
                precondition.state() == MembershipVersionPrecondition.State.MALFORMED),
            org.mockito.ArgumentMatchers.eq("Ana Silva"),
            org.mockito.ArgumentMatchers.eq(false),
            org.mockito.ArgumentMatchers.eq("Correção")))
        .thenReturn(Uni.createFrom().failure(new InvalidMembershipPreconditionException()));
    Response malformed =
        resource
            .update(
                championshipId.toString(),
                athleteId.toString(),
                "*",
                "{\"fullName\":\"Ana Silva\",\"justification\":\"Correção\"}")
            .await()
            .indefinitely();
    assertEquals(400, malformed.getStatus());
  }

  @Test
  void rejectsAnonymousMalformedIdentifiersAndInvalidRequestBodies() {
    when(identity.isAnonymous()).thenReturn(true);
    assertEquals(
        401,
        resource
            .list(championshipId.toString(), null, null, null, mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        401,
        resource
            .create(championshipId.toString(), "{}", mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    when(identity.isAnonymous()).thenReturn(false);
    assertEquals(
        404, resource.get("not-a-uuid", athleteId.toString()).await().indefinitely().getStatus());
    assertEquals(
        404,
        resource
            .update(championshipId.toString(), "not-a-uuid", null, "{}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .create(championshipId.toString(), "{", mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .create(championshipId.toString(), "{\"fullName\":12}", mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .update(championshipId.toString(), athleteId.toString(), null, "{\"unknown\":true}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .remove(championshipId.toString(), athleteId.toString(), null, "{\"unknown\":true}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .updatePublicAuthorization(
                championshipId.toString(), athleteId.toString(), null, "{\"authorized\":1}")
            .await()
            .indefinitely()
            .getStatus());
  }

  @Test
  void mapsAuthorizationPreconditionDuplicateDependencyAndUnexpectedFailures() {
    assertStatus(new LocalIdentityNotProvisionedException(), 404);
    assertStatus(new ChampionshipNotFoundException(), 404);
    assertStatus(new AthleteFailure(AthleteFailure.Code.NOT_FOUND), 404);
    assertStatus(new InsufficientChampionshipPermissionException(), 403);
    assertStatus(new MissingMembershipPreconditionException(), 428);
    assertStatus(new InvalidMembershipPreconditionException(), 400);
    assertStatus(new AthleteFailure(AthleteFailure.Code.VERSION_STALE), 412);
    assertStatus(new jakarta.persistence.OptimisticLockException("stale"), 412);
    assertStatus(new IllegalStateException("wrapped", new StaleStateException("stale")), 412);
    assertStatus(new PotentialDuplicateAthleteException(List.of(athlete("Ana Souza", 0))), 409);
    assertStatus(new AthleteFailure(AthleteFailure.Code.HAS_DEPENDENCIES), 409);
    assertStatus(new InvalidAthleteException(), 400);
    assertStatus(new InvalidAthleteQueryException(), 400);
    assertStatus(new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION), 400);
    assertStatus(new AthleteFailure(AthleteFailure.Code.INVALID_PAGE_SIZE), 400);
    assertStatus(new IllegalArgumentException("bad"), 400);
    assertStatus(new IllegalStateException("unexpected"), 500);
  }

  private void assertStatus(Throwable failure, int expectedStatus) {
    when(getAthlete.execute(championshipId, athleteId))
        .thenReturn(Uni.createFrom().failure(failure));
    Response response =
        resource.get(championshipId.toString(), athleteId.toString()).await().indefinitely();
    assertEquals(expectedStatus, response.getStatus());
    if (expectedStatus >= 400)
      assertEquals("application/problem+json", response.getMediaType().toString());
  }

  private boolean isVersion(MembershipVersionPrecondition actual, long expected) {
    var parsed = IfMatchParser.parse("\"" + expected + "\"");
    return actual != null
        && actual.state() == parsed.state()
        && actual.version() == parsed.version();
  }

  private Athlete athlete(String fullName, long version) {
    return new Athlete(
        athleteId,
        championshipId,
        fullName,
        Athlete.canonicalName(fullName),
        Instant.parse("2026-12-18T12:00:00Z"),
        Instant.parse("2026-12-18T12:00:00Z"),
        version);
  }
}
