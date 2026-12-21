package br.com.squadra.resources.v1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidChampionshipCursorException;
import br.com.squadra.application.championship.InvalidChampionshipPageSizeException;
import br.com.squadra.application.championship.InvalidMembershipChangeException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipNotFoundException;
import br.com.squadra.application.championship.MembershipVersionConflictException;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.application.championship.OwnerMembershipImmutableException;
import br.com.squadra.application.championship.member.command.ChampionshipMemberCommands;
import br.com.squadra.application.championship.member.query.ChampionshipMemberQueries;
import br.com.squadra.application.championship.member.query.model.ChampionshipMemberPage;
import br.com.squadra.application.championship.member.query.model.ChampionshipMemberSummary;
import br.com.squadra.domain.championship.EffectiveChampionshipPermission;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.resources.http.IfMatchParser;
import br.com.squadra.resources.v1.member.resource.ChampionshipMemberResource;
import br.com.squadra.resources.v1.member.response.ChampionshipMemberListResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.persistence.OptimisticLockException;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.hibernate.StaleStateException;
import org.junit.jupiter.api.Test;

class ChampionshipMemberResourceUnitTest {

  private final UUID championshipId = UUID.randomUUID();
  private final UUID memberId = UUID.randomUUID();
  private final ChampionshipMemberCommands commands = mock(ChampionshipMemberCommands.class);
  private final ChampionshipMemberQueries queries = mock(ChampionshipMemberQueries.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipMemberResource resource =
      new ChampionshipMemberResource(commands, queries, identity, new ObjectMapper());
  private final ChampionshipMemberSummary summary =
      new ChampionshipMemberSummary(
          memberId,
          "COLLABORATOR",
          Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
          List.of(
              EffectiveChampionshipPermission.READ_CHAMPIONSHIP,
              EffectiveChampionshipPermission.EDIT_CHAMPIONSHIP),
          Instant.parse("2026-12-16T12:00:00Z"),
          Instant.parse("2026-12-17T12:00:00Z"),
          3);

  @Test
  void rejectsAnonymousAndMalformedIdentifiersBeforeCallingUseCases() {
    when(identity.isAnonymous()).thenReturn(true);
    assertProblem(resource.list(championshipId.toString(), null, null).await().indefinitely(), 401);
    assertProblem(resource.me(championshipId.toString()).await().indefinitely(), 401);
    assertProblem(
        resource.get(championshipId.toString(), memberId.toString()).await().indefinitely(), 401);
    assertProblem(
        resource
            .updatePermissions(championshipId.toString(), memberId.toString(), null, "{}")
            .await()
            .indefinitely(),
        401);
    assertProblem(
        resource
            .remove(championshipId.toString(), memberId.toString(), null, "{}")
            .await()
            .indefinitely(),
        401);

    when(identity.isAnonymous()).thenReturn(false);
    assertProblem(resource.list("not-a-uuid", null, null).await().indefinitely(), 404);
    assertProblem(resource.me("not-a-uuid").await().indefinitely(), 404);
    assertProblem(resource.get(championshipId.toString(), "bad-id").await().indefinitely(), 404);
    assertProblem(
        resource
            .updatePermissions("bad-id", memberId.toString(), "\"0\"", "{}")
            .await()
            .indefinitely(),
        404);
    assertProblem(
        resource.remove(championshipId.toString(), "bad-id", "\"0\"", "{}").await().indefinitely(),
        404);
  }

  @Test
  void returnsMembershipRepresentationsAndNoStoreHeaders() {
    when(identity.isAnonymous()).thenReturn(false);
    when(queries.list(championshipId, null, null))
        .thenReturn(Uni.createFrom().item(new ChampionshipMemberPage(List.of(summary), null)));
    when(queries.me(championshipId)).thenReturn(Uni.createFrom().item(summary));
    when(queries.get(championshipId, memberId)).thenReturn(Uni.createFrom().item(summary));
    when(commands.updatePermissions(
            championshipId,
            memberId,
            IfMatchParser.parse("\"2\""),
            Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
            "Reason"))
        .thenReturn(Uni.createFrom().item(summary));
    when(commands.remove(championshipId, memberId, IfMatchParser.parse("\"2\""), "Reason"))
        .thenReturn(Uni.createFrom().voidItem());

    Response list = resource.list(championshipId.toString(), null, null).await().indefinitely();
    assertEquals(200, list.getStatus());
    assertEquals("no-store", list.getHeaderString("Cache-Control"));
    assertInstanceOf(ChampionshipMemberListResponse.class, list.getEntity());
    assertEquals(200, resource.me(championshipId.toString()).await().indefinitely().getStatus());
    assertEquals(
        200,
        resource
            .get(championshipId.toString(), memberId.toString())
            .await()
            .indefinitely()
            .getStatus());

    Response update =
        resource
            .updatePermissions(
                championshipId.toString(),
                memberId.toString(),
                "\"2\"",
                "{\"permissions\":[\"EDIT_CHAMPIONSHIP\"],\"justification\":\"Reason\"}")
            .await()
            .indefinitely();
    assertEquals(200, update.getStatus());
    assertEquals("\"3\"", update.getHeaderString("ETag"));
    assertEquals(
        204,
        resource
            .remove(
                championshipId.toString(),
                memberId.toString(),
                "\"2\"",
                "{\"justification\":\"Reason\"}")
            .await()
            .indefinitely()
            .getStatus());
  }

  @Test
  void mapsInvalidJsonAndRejectedFieldsToProblemDetails() {
    when(identity.isAnonymous()).thenReturn(false);
    assertProblem(
        resource
            .updatePermissions(championshipId.toString(), memberId.toString(), "\"0\"", "{")
            .await()
            .indefinitely(),
        400);
    assertProblem(
        resource
            .updatePermissions(
                championshipId.toString(),
                memberId.toString(),
                "\"0\"",
                "{\"permissions\":[\"OWNER\"]}")
            .await()
            .indefinitely(),
        422);
    assertProblem(
        resource
            .remove(championshipId.toString(), memberId.toString(), "\"0\"", "{\"role\":\"OWNER\"}")
            .await()
            .indefinitely(),
        400);
  }

  @Test
  void mapsAuthorizationPreconditionsBusinessConflictsAndPersistenceFailures() {
    when(identity.isAnonymous()).thenReturn(false);
    assertFailure(
        InsufficientChampionshipPermissionException.class,
        403,
        "INSUFFICIENT_CHAMPIONSHIP_PERMISSION");
    assertFailure(ChampionshipNotFoundException.class, 404, null);
    assertFailure(LocalIdentityNotProvisionedException.class, 404, null);
    assertFailure(MembershipNotFoundException.class, 404, null);
    assertFailure(MissingMembershipPreconditionException.class, 428, null);
    assertFailure(InvalidMembershipPreconditionException.class, 400, null);
    assertFailure(MembershipVersionConflictException.class, 412, "MEMBERSHIP_VERSION_STALE");
    assertFailure(OwnerMembershipImmutableException.class, 409, null);
    assertFailure(InvalidMembershipChangeException.class, 422, "INVALID_MEMBERSHIP_CHANGE");
    assertFailure(InvalidChampionshipCursorException.class, 400, null);
    assertFailure(InvalidChampionshipPageSizeException.class, 400, null);
    assertFailure(IllegalArgumentException.class, 400, null);
    assertFailure(new IllegalStateException("wrapped"), new OptimisticLockException("stale"), 412);
    assertFailure(new IllegalStateException("wrapped"), new StaleStateException("stale"), 412);

    when(queries.me(championshipId))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("sensitive db detail")));
    Response failure = resource.me(championshipId.toString()).await().indefinitely();
    assertProblem(failure, 500);
    assertEquals(
        "Não foi possível concluir a operação agora.",
        ((ProblemDetails) failure.getEntity()).detail());
  }

  private void assertFailure(Class<? extends Throwable> failureType, int status, String code) {
    Throwable error;
    try {
      error = failureType.getConstructor().newInstance();
    } catch (ReflectiveOperationException exception) {
      throw new AssertionError(exception);
    }
    assertFailure(error, null, status, code);
  }

  private void assertFailure(Throwable error, Throwable cause, int status) {
    assertFailure(error, cause, status, "MEMBERSHIP_VERSION_STALE");
  }

  private void assertFailure(Throwable error, Throwable cause, int status, String code) {
    Throwable failure = cause == null ? error : new RuntimeException(error.getMessage(), cause);
    when(queries.me(championshipId)).thenReturn(Uni.createFrom().failure(failure));
    Response response = resource.me(championshipId.toString()).await().indefinitely();
    assertProblem(response, status);
    if (code != null) assertEquals(code, ((ProblemDetails) response.getEntity()).code());
  }

  private static void assertProblem(Response response, int status) {
    assertEquals(status, response.getStatus());
    assertEquals("application/problem+json", response.getMediaType().toString());
    assertInstanceOf(ProblemDetails.class, response.getEntity());
    assertEquals("no-store", response.getHeaderString("Cache-Control"));
  }
}
