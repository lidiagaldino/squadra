package br.com.squadra.resources.v1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.application.team.ManageChampionshipTeams;
import br.com.squadra.application.team.TeamFailure;
import br.com.squadra.application.team.TeamPage;
import br.com.squadra.domain.team.InvalidTeamException;
import br.com.squadra.domain.team.InvalidTeamQueryException;
import br.com.squadra.domain.team.Team;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.MultivaluedHashMap;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriBuilder;
import jakarta.ws.rs.core.UriInfo;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.StaleStateException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ChampionshipTeamResourceUnitTest {

  private final UUID championshipId = UUID.randomUUID();
  private final UUID categoryId = UUID.randomUUID();
  private final UUID teamId = UUID.randomUUID();
  private final ManageChampionshipTeams useCase = mock(ManageChampionshipTeams.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipTeamResource resource =
      new ChampionshipTeamResource(useCase, identity, new ObjectMapper());

  @BeforeEach
  void setUp() {
    when(identity.isAnonymous()).thenReturn(false);
  }

  @Test
  void returnsTeamContractsWithCommittedVersionEtagsAndNoStore() {
    Team team = team(3);
    when(useCase.list(championshipId, categoryId, 10, null, "aurora"))
        .thenReturn(Uni.createFrom().item(new TeamPage(List.of(team), null)));
    UriInfo listUri = mock(UriInfo.class);
    var queryParameters = new MultivaluedHashMap<String, String>();
    queryParameters.add("q", "aurora");
    when(listUri.getQueryParameters()).thenReturn(queryParameters);
    Response listed =
        resource
            .list(championshipId.toString(), categoryId.toString(), 10, null, "aurora", listUri)
            .await()
            .indefinitely();
    assertEquals(200, listed.getStatus());
    assertEquals("no-store", listed.getHeaderString("Cache-Control"));

    when(useCase.get(championshipId, categoryId, teamId)).thenReturn(Uni.createFrom().item(team));
    Response detail =
        resource
            .get(championshipId.toString(), categoryId.toString(), teamId.toString())
            .await()
            .indefinitely();
    assertEquals(200, detail.getStatus());
    assertEquals("\"3\"", detail.getHeaderString("ETag"));
    assertEquals(3L, ((TeamResponse) detail.getEntity()).version());

    UriInfo createUri = mock(UriInfo.class);
    UriBuilder pathBuilder = mock(UriBuilder.class);
    when(createUri.getAbsolutePathBuilder()).thenReturn(pathBuilder);
    when(pathBuilder.path(teamId.toString())).thenReturn(pathBuilder);
    when(pathBuilder.build()).thenReturn(URI.create("http://localhost/teams/" + teamId));
    when(useCase.create(championshipId, categoryId, "Aurora FC", "Cadastro"))
        .thenReturn(Uni.createFrom().item(team));
    Response created =
        resource
            .create(
                championshipId.toString(),
                categoryId.toString(),
                "{\"name\":\"Aurora FC\",\"justification\":\"Cadastro\"}",
                createUri)
            .await()
            .indefinitely();
    assertEquals(201, created.getStatus());
    assertEquals("\"3\"", created.getHeaderString("ETag"));

    when(useCase.update(championshipId, categoryId, teamId, "\"2\"", true, "Aurora FC", "Ajuste"))
        .thenReturn(Uni.createFrom().item(team));
    Response updated =
        resource
            .update(
                championshipId.toString(),
                categoryId.toString(),
                teamId.toString(),
                "\"2\"",
                "{\"name\":\"Aurora FC\",\"justification\":\"Ajuste\"}")
            .await()
            .indefinitely();
    assertEquals(200, updated.getStatus());
    assertEquals("\"3\"", updated.getHeaderString("ETag"));

    when(useCase.delete(championshipId, categoryId, teamId, "\"3\"", "Remoção"))
        .thenReturn(Uni.createFrom().voidItem());
    Response removed =
        resource
            .remove(
                championshipId.toString(),
                categoryId.toString(),
                teamId.toString(),
                "\"3\"",
                "{\"justification\":\"Remoção\"}")
            .await()
            .indefinitely();
    assertEquals(204, removed.getStatus());
  }

  @Test
  void rejectsAnonymousMalformedIdentifiersAndInvalidBodies() {
    when(identity.isAnonymous()).thenReturn(true);
    assertEquals(
        401,
        resource
            .list(championshipId.toString(), null, null, null, null, mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    when(identity.isAnonymous()).thenReturn(false);
    UriInfo listUri = mock(UriInfo.class);
    when(listUri.getQueryParameters()).thenReturn(new MultivaluedHashMap<>());
    assertEquals(
        404,
        resource.list("bad", null, null, null, null, listUri).await().indefinitely().getStatus());
    assertEquals(
        400,
        resource
            .list(championshipId.toString(), "bad", null, null, null, listUri)
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .create(championshipId.toString(), categoryId.toString(), "{", mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .create(
                championshipId.toString(),
                categoryId.toString(),
                "{\"name\":12}",
                mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .update(
                championshipId.toString(),
                categoryId.toString(),
                teamId.toString(),
                null,
                "{\"name\":null}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .update(championshipId.toString(), categoryId.toString(), teamId.toString(), null, "[]")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .update(
                championshipId.toString(),
                categoryId.toString(),
                teamId.toString(),
                null,
                "{\"unexpected\":true}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .update(
                championshipId.toString(),
                categoryId.toString(),
                teamId.toString(),
                null,
                "{\"name\":12}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .remove(
                championshipId.toString(),
                categoryId.toString(),
                teamId.toString(),
                null,
                "{\"unexpected\":true}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .remove(championshipId.toString(), categoryId.toString(), teamId.toString(), null, "[]")
            .await()
            .indefinitely()
            .getStatus());
  }

  @Test
  void mapsAccessPreconditionsValidationConflictsAndUnexpectedFailures() {
    assertStatus(new LocalIdentityNotProvisionedException(), 404);
    assertStatus(new ChampionshipNotFoundException(), 404);
    assertStatus(new TeamFailure(TeamFailure.Code.NOT_FOUND), 404);
    assertStatus(new TeamFailure(TeamFailure.Code.CATEGORY_NOT_FOUND), 404);
    assertStatus(new InsufficientChampionshipPermissionException(), 403);
    assertStatus(new MissingMembershipPreconditionException(), 428);
    assertStatus(new InvalidMembershipPreconditionException(), 400);
    assertStatus(new TeamFailure(TeamFailure.Code.VERSION_STALE), 412);
    assertStatus(new jakarta.persistence.OptimisticLockException("stale"), 412);
    assertStatus(new IllegalStateException("outer", new StaleStateException("stale")), 412);
    assertStatus(new TeamFailure(TeamFailure.Code.NAME_ALREADY_EXISTS), 409);
    assertStatus(new TeamFailure(TeamFailure.Code.HAS_DEPENDENCIES), 409);
    assertStatus(new InvalidTeamException(), 422);
    assertStatus(new InvalidTeamQueryException(), 400);
    assertStatus(new TeamFailure(TeamFailure.Code.INVALID_QUERY), 400);
    assertStatus(new TeamFailure(TeamFailure.Code.INVALID_CURSOR), 400);
    assertStatus(new TeamFailure(TeamFailure.Code.INVALID_PAGE_SIZE), 400);
    assertStatus(new TeamFailure(TeamFailure.Code.INVALID_JUSTIFICATION), 422);
    assertStatus(new IllegalArgumentException("invalid"), 400);
    assertStatus(new IllegalStateException("unexpected"), 500);
  }

  private void assertStatus(Throwable failure, int expected) {
    when(useCase.get(championshipId, categoryId, teamId))
        .thenReturn(Uni.createFrom().failure(failure));
    Response response =
        resource
            .get(championshipId.toString(), categoryId.toString(), teamId.toString())
            .await()
            .indefinitely();
    assertEquals(expected, response.getStatus());
    if (expected >= 400)
      assertEquals("application/problem+json", response.getMediaType().toString());
  }

  private Team team(long version) {
    Instant now = Instant.parse("2026-12-18T12:00:00Z");
    return new Team(
        teamId, championshipId, categoryId, "Aurora FC", "aurora fc", now, now, version);
  }
}
