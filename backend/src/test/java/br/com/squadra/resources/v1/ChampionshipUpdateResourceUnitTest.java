package br.com.squadra.resources.v1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.championship.ChampionshipDetails;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.ChampionshipVersionConflictException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.UpdateChampionship;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.MembershipRole;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.persistence.OptimisticLockException;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChampionshipUpdateResourceUnitTest {

  private final UpdateChampionship useCase = mock(UpdateChampionship.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipUpdateResource resource =
      new ChampionshipUpdateResource(
          useCase, identity, new com.fasterxml.jackson.databind.ObjectMapper());

  @Test
  void validatesAuthenticationIdentifierAndIfMatchBeforeCallingTheUseCase() {
    when(identity.isAnonymous()).thenReturn(true);
    assertProblem(
        resource.patch(UUID.randomUUID().toString(), null, "{}").await().indefinitely(), 401);

    when(identity.isAnonymous()).thenReturn(false);
    when(useCase.requireEditAccess(any())).thenReturn(Uni.createFrom().voidItem());
    assertProblem(resource.patch("malformed", "\"0\"", "{}").await().indefinitely(), 404);
    Response missingPrecondition =
        resource.patch(UUID.randomUUID().toString(), null, "{}").await().indefinitely();
    assertProblem(missingPrecondition, 428);
    assertEquals(428, ((ProblemDetails) missingPrecondition.getEntity()).status());
    assertProblem(
        resource.patch(UUID.randomUUID().toString(), "W/\"0\"", "{}").await().indefinitely(), 400);
    assertProblem(
        resource.patch(UUID.randomUUID().toString(), "\"1\", \"2\"", "{}").await().indefinitely(),
        400);
  }

  @Test
  void mapsAuthorizationFailuresBeforeMissingOrMalformedPreconditions() {
    when(identity.isAnonymous()).thenReturn(false);
    UUID id = UUID.randomUUID();
    when(useCase.requireEditAccess(any()))
        .thenReturn(Uni.createFrom().failure(new ChampionshipNotFoundException()));
    assertProblem(resource.patch(id.toString(), null, "{}").await().indefinitely(), 404);
    assertProblem(resource.patch(id.toString(), "malformed", "{}").await().indefinitely(), 404);

    when(useCase.requireEditAccess(any()))
        .thenReturn(Uni.createFrom().failure(new InsufficientChampionshipPermissionException()));
    assertProblem(resource.patch(id.toString(), null, "{}").await().indefinitely(), 403);
    assertProblem(resource.patch(id.toString(), "malformed", "{}").await().indefinitely(), 403);
  }

  @Test
  void parsesOnlyCanonicalNumericStrongEntityTags() {
    assertEquals(0, ChampionshipUpdateResource.parseVersion("\"0\""));
    assertEquals(23, ChampionshipUpdateResource.parseVersion("\"23\""));
    assertThrows(
        IllegalArgumentException.class, () -> ChampionshipUpdateResource.parseVersion(null));
    assertThrows(
        IllegalArgumentException.class, () -> ChampionshipUpdateResource.parseVersion("*"));
    assertThrows(
        IllegalArgumentException.class, () -> ChampionshipUpdateResource.parseVersion("\"01\""));
    assertThrows(
        IllegalArgumentException.class,
        () -> ChampionshipUpdateResource.parseVersion("\"999999999999999999999\""));
  }

  @Test
  void mapsMalformedAndUnsupportedPatchBodiesToProblemDetails() {
    when(identity.isAnonymous()).thenReturn(false);
    assertProblem(
        resource.patch(UUID.randomUUID().toString(), "\"0\"", "{").await().indefinitely(), 400);
    assertProblem(
        resource
            .patch(UUID.randomUUID().toString(), "\"0\"", "{\"status\":\"ACTIVE\"}")
            .await()
            .indefinitely(),
        400);
  }

  @Test
  void mapsConcealmentPermissionConflictValidationAndUnexpectedFailures() {
    when(identity.isAnonymous()).thenReturn(false);
    UUID id = UUID.randomUUID();
    when(useCase.execute(any(), anyLong(), any()))
        .thenReturn(Uni.createFrom().failure(new LocalIdentityNotProvisionedException()));
    assertProblem(resource.patch(id.toString(), "\"0\"", "{}").await().indefinitely(), 404);
    when(useCase.execute(any(), anyLong(), any()))
        .thenReturn(Uni.createFrom().failure(new ChampionshipNotFoundException()));
    assertProblem(resource.patch(id.toString(), "\"0\"", "{}").await().indefinitely(), 404);
    when(useCase.execute(any(), anyLong(), any()))
        .thenReturn(Uni.createFrom().failure(new InsufficientChampionshipPermissionException()));
    assertProblem(resource.patch(id.toString(), "\"0\"", "{}").await().indefinitely(), 403);
    when(useCase.execute(any(), anyLong(), any()))
        .thenReturn(Uni.createFrom().failure(new ChampionshipVersionConflictException()));
    assertProblem(resource.patch(id.toString(), "\"0\"", "{}").await().indefinitely(), 412);
    when(useCase.execute(any(), anyLong(), any()))
        .thenReturn(Uni.createFrom().failure(new OptimisticLockException("internal row detail")));
    assertProblem(resource.patch(id.toString(), "\"0\"", "{}").await().indefinitely(), 412);
    when(useCase.execute(any(), anyLong(), any()))
        .thenReturn(Uni.createFrom().failure(new IllegalArgumentException("bad domain value")));
    assertProblem(resource.patch(id.toString(), "\"0\"", "{}").await().indefinitely(), 400);
    when(useCase.execute(any(), anyLong(), any()))
        .thenReturn(
            Uni.createFrom().failure(new IllegalStateException("sensitive database detail")));
    Response failure = resource.patch(id.toString(), "\"0\"", "{}").await().indefinitely();
    assertProblem(failure, 500);
    assertEquals(
        "Não foi possível salvar as alterações agora.",
        ((ProblemDetails) failure.getEntity()).detail());
  }

  @Test
  void returnsUpdatedRepresentationAndTheNextEntityTag() {
    when(identity.isAnonymous()).thenReturn(false);
    Championship current =
        Championship.create("After patch", null, null, null, null, null, Instant.EPOCH);
    Championship updated = current.withVersion(5);
    ChampionshipDetails details = new ChampionshipDetails(updated, MembershipRole.OWNER);
    when(useCase.execute(any(), anyLong(), any())).thenReturn(Uni.createFrom().item(details));

    Response response =
        resource
            .patch(current.id().toString(), "\"4\"", "{\"name\":\"After patch\"}")
            .await()
            .indefinitely();

    assertEquals(200, response.getStatus());
    assertEquals("\"5\"", response.getHeaderString("ETag"));
    assertEquals("no-store", response.getHeaderString("Cache-Control"));
    ChampionshipDetailsResponse body =
        assertInstanceOf(ChampionshipDetailsResponse.class, response.getEntity());
    assertEquals("After patch", body.name());
    assertEquals(5, body.version());
  }

  private static void assertProblem(Response response, int status) {
    assertEquals(status, response.getStatus());
    assertEquals("application/problem+json", response.getMediaType().toString());
    assertInstanceOf(ProblemDetails.class, response.getEntity());
  }
}
