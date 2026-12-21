package br.com.squadra.resources.v1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.query.GetChampionshipDetails;
import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.resources.v1.championship.resource.ChampionshipDetailsResource;
import br.com.squadra.resources.v1.championship.response.ChampionshipDetailsResponse;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChampionshipDetailsResourceUnitTest {

  private final GetChampionshipDetails useCase = mock(GetChampionshipDetails.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipDetailsResource resource =
      new ChampionshipDetailsResource(useCase, identity);

  @Test
  void rejectsAnonymousAndMalformedIdentifiers() {
    when(identity.isAnonymous()).thenReturn(true);
    assertProblem(resource.get(UUID.randomUUID().toString()).await().indefinitely(), 401);

    when(identity.isAnonymous()).thenReturn(false);
    assertProblem(resource.get("invalid").await().indefinitely(), 404);
  }

  @Test
  void mapsUnknownOrUnprovisionedChampionshipToTheSameNotFoundResponse() {
    when(identity.isAnonymous()).thenReturn(false);
    when(useCase.execute(org.mockito.ArgumentMatchers.any()))
        .thenReturn(Uni.createFrom().failure(new ChampionshipNotFoundException()));
    assertProblem(resource.get(UUID.randomUUID().toString()).await().indefinitely(), 404);

    when(useCase.execute(org.mockito.ArgumentMatchers.any()))
        .thenReturn(Uni.createFrom().failure(new LocalIdentityNotProvisionedException()));
    Response response = resource.get(UUID.randomUUID().toString()).await().indefinitely();
    assertProblem(response, 404);
    assertEquals(
        "O campeonato não está disponível.", ((ProblemDetails) response.getEntity()).detail());
  }

  @Test
  void mapsUnexpectedFailuresWithoutLeakingPersistenceDetails() {
    when(identity.isAnonymous()).thenReturn(false);
    when(useCase.execute(org.mockito.ArgumentMatchers.any()))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("private database detail")));

    Response response = resource.get(UUID.randomUUID().toString()).await().indefinitely();

    assertProblem(response, 500);
    assertEquals(
        "Não foi possível carregar os detalhes agora.",
        ((ProblemDetails) response.getEntity()).detail());
  }

  @Test
  void returnsExplicitChampionshipDtoAndStrongVersionTag() {
    when(identity.isAnonymous()).thenReturn(false);
    Championship championship =
        Championship.create(
            "Visible only to its owner", null, null, null, null, null, Instant.EPOCH);
    when(useCase.execute(org.mockito.ArgumentMatchers.any()))
        .thenReturn(
            Uni.createFrom().item(new ChampionshipDetails(championship, MembershipRole.OWNER)));

    Response response = resource.get(championship.id().toString()).await().indefinitely();

    assertEquals(200, response.getStatus());
    assertEquals("\"0\"", response.getHeaderString("ETag"));
    assertEquals("no-store", response.getHeaderString("Cache-Control"));
    ChampionshipDetailsResponse body =
        assertInstanceOf(ChampionshipDetailsResponse.class, response.getEntity());
    assertEquals(championship.id(), body.id());
    assertEquals(MembershipRole.OWNER.name(), body.membershipRole());
    assertEquals(
        List.of(
            "READ_CHAMPIONSHIP",
            "EDIT_CHAMPIONSHIP",
            "MANAGE_CATEGORIES",
            "MANAGE_TEAMS",
            "MANAGE_ATHLETES"),
        body.effectivePermissions());
    assertEquals(0, body.version());
  }

  private static void assertProblem(Response response, int status) {
    assertEquals(status, response.getStatus());
    assertEquals("application/problem+json", response.getMediaType().toString());
    assertInstanceOf(ProblemDetails.class, response.getEntity());
  }
}
