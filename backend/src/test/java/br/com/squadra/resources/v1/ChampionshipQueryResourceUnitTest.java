package br.com.squadra.resources.v1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.squadra.application.championship.InvalidChampionshipCursorException;
import br.com.squadra.application.championship.InvalidChampionshipPageSizeException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.query.ListChampionships;
import br.com.squadra.application.championship.query.model.ChampionshipListItem;
import br.com.squadra.application.championship.query.model.ChampionshipPage;
import br.com.squadra.domain.championship.ChampionshipStatus;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.resources.v1.championship.resource.ChampionshipQueryResource;
import br.com.squadra.resources.v1.championship.response.ChampionshipListResponse;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChampionshipQueryResourceUnitTest {

  private final ListChampionships useCase = mock(ListChampionships.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipQueryResource resource =
      new ChampionshipQueryResource(useCase, identity);

  @Test
  void rejectsAnonymousRequestsWithoutInvokingTheQuery() {
    when(identity.isAnonymous()).thenReturn(true);

    Response response = resource.list(null, "malformed").await().indefinitely();

    assertProblem(response, 401);
    verify(useCase, never()).execute(any(), any());
  }

  @Test
  void returnsTheMappedBoundedPageAndNoStoreHeader() {
    when(identity.isAnonymous()).thenReturn(false);
    ChampionshipListItem item =
        new ChampionshipListItem(
            UUID.randomUUID(),
            "Cup",
            null,
            null,
            null,
            ChampionshipStatus.DRAFT,
            false,
            MembershipRole.OWNER,
            Instant.EPOCH);
    when(useCase.execute(20, null))
        .thenReturn(Uni.createFrom().item(new ChampionshipPage(List.of(item), "opaque-next")));

    Response response = resource.list(20, null).await().indefinitely();

    assertEquals(200, response.getStatus());
    assertEquals("no-store", response.getHeaderString("Cache-Control"));
    ChampionshipListResponse body =
        assertInstanceOf(ChampionshipListResponse.class, response.getEntity());
    assertEquals("Cup", body.items().getFirst().name());
    assertEquals("OWNER", body.items().getFirst().membershipRole());
    assertEquals("opaque-next", body.nextCursor());
  }

  @Test
  void mapsInvalidPaginationMissingIdentityAndPersistenceFailures() {
    when(identity.isAnonymous()).thenReturn(false);
    when(useCase.execute(isNull(), isNull()))
        .thenReturn(Uni.createFrom().failure(new InvalidChampionshipCursorException()));
    assertProblem(resource.list(null, null).await().indefinitely(), 400);

    when(useCase.execute(0, null))
        .thenReturn(Uni.createFrom().failure(new InvalidChampionshipPageSizeException()));
    assertProblem(resource.list(0, null).await().indefinitely(), 400);

    when(useCase.execute(20, null))
        .thenReturn(Uni.createFrom().failure(new LocalIdentityNotProvisionedException()));
    assertProblem(resource.list(20, null).await().indefinitely(), 404);

    when(useCase.execute(21, "opaque"))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("private database detail")));
    Response response = resource.list(21, "opaque").await().indefinitely();
    assertProblem(response, 500);
    assertEquals(
        "Não foi possível carregar a lista agora.",
        ((ProblemDetails) response.getEntity()).detail());
  }

  private static void assertProblem(Response response, int status) {
    assertEquals(status, response.getStatus());
    assertEquals("application/problem+json", response.getMediaType().toString());
    assertInstanceOf(ProblemDetails.class, response.getEntity());
  }
}
