package br.com.squadra.resources.v1.championship.resource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.command.CreateChampionship;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.championship.request.CreateChampionshipRequest;
import br.com.squadra.resources.v1.championship.response.ChampionshipResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class ChampionshipResourceUnitTest {

  private final CreateChampionship useCase = mock(CreateChampionship.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipResource resource =
      new ChampionshipResource(useCase, identity, new ObjectMapper());

  @Test
  void returnsProblemDetailsForAnonymousRequestsBeforeReadingInput() {
    when(identity.isAnonymous()).thenReturn(true);

    Response response = resource.createRequest(null).await().indefinitely();

    assertProblem(response, 401);
  }

  @Test
  void rejectsMissingAndAuthorityBearingRequests() {
    when(identity.isAnonymous()).thenReturn(false);
    assertProblem(resource.createRequest(null).await().indefinitely(), 400);

    CreateChampionshipRequest unsupported = request();
    unsupported.captureUnsupportedField("ownerId", "untrusted");
    assertProblem(resource.createRequest(unsupported).await().indefinitely(), 400);

    CreateChampionshipRequest nullTimeZone = request();
    nullTimeZone.setTimeZone(null);
    assertProblem(resource.createRequest(nullTimeZone).await().indefinitely(), 400);
  }

  @Test
  void mapsMalformedJsonToProblemDetails() {
    when(identity.isAnonymous()).thenReturn(false);
    assertProblem(resource.create("{").await().indefinitely(), 400);
  }

  @Test
  void mapsMalformedDateAndBusinessValidationToProblemDetails() {
    when(identity.isAnonymous()).thenReturn(false);
    CreateChampionshipRequest malformedDate = request();
    malformedDate.startDate = "2026-02-30";
    malformedDate.endDate = "2026-03-01";
    assertProblem(resource.createRequest(malformedDate).await().indefinitely(), 400);

    when(useCase.execute(any()))
        .thenReturn(Uni.createFrom().failure(new IllegalArgumentException("invalid value")));
    assertProblem(resource.createRequest(request()).await().indefinitely(), 400);
  }

  @Test
  void mapsMissingLocalIdentityAndPersistenceFailuresWithoutLeakingDetails() {
    when(identity.isAnonymous()).thenReturn(false);
    when(useCase.execute(any()))
        .thenReturn(Uni.createFrom().failure(new LocalIdentityNotProvisionedException()));
    assertProblem(resource.createRequest(request()).await().indefinitely(), 404);

    when(useCase.execute(any()))
        .thenReturn(
            Uni.createFrom().failure(new IllegalStateException("sensitive database detail")));
    Response response = resource.createRequest(request()).await().indefinitely();
    assertProblem(response, 500);
    assertEquals(
        "Não foi possível criar o campeonato agora.",
        ((ProblemDetails) response.getEntity()).detail());
  }

  @Test
  void returnsCreatedRepresentationAndLocation() {
    when(identity.isAnonymous()).thenReturn(false);
    Instant now = Instant.parse("2026-12-16T12:00:00Z");
    Championship championship =
        Championship.create(
            "First cup",
            null,
            LocalDate.of(2026, 4, 3),
            LocalDate.of(2026, 4, 3),
            null,
            Championship.DEFAULT_TIME_ZONE,
            now);
    when(useCase.execute(any())).thenReturn(Uni.createFrom().item(championship));

    Response response = resource.createRequest(request()).await().indefinitely();

    assertEquals(201, response.getStatus());
    assertEquals("/api/v1/championships/" + championship.id(), response.getLocation().getPath());
    assertEquals("no-store", response.getHeaderString("Cache-Control"));
    ChampionshipResponse body = assertInstanceOf(ChampionshipResponse.class, response.getEntity());
    assertEquals(championship.id(), body.id());
    assertEquals("DRAFT", body.status());
    assertEquals(false, body.isPublished());
  }

  private static CreateChampionshipRequest request() {
    CreateChampionshipRequest request = new CreateChampionshipRequest();
    request.name = "First cup";
    return request;
  }

  private static void assertProblem(Response response, int status) {
    assertEquals(status, response.getStatus());
    assertEquals("application/problem+json", response.getMediaType().toString());
    assertInstanceOf(ProblemDetails.class, response.getEntity());
  }
}
