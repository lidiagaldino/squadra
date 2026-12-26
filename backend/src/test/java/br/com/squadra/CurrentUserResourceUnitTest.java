package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.user.GetCurrentUser;
import br.com.squadra.application.user.ProvisionCurrentUser;
import br.com.squadra.application.user.model.ProvisionedUser;
import br.com.squadra.domain.user.User;
import br.com.squadra.resources.v1.user.resource.CurrentUserResource;
import br.com.squadra.resources.v1.user.response.CurrentUserResponse;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CurrentUserResourceUnitTest {

  private static final User USER =
      new User(
          UUID.randomUUID(),
          "https://private-issuer.example/",
          "private-subject",
          null,
          "Organizer",
          Instant.parse("2026-01-01T00:00:00Z"));

  @Test
  void mapsFirstProvisionToCreatedResponseWithoutExternalIdentityKeys() {
    ProvisionCurrentUser provision = mock(ProvisionCurrentUser.class);
    GetCurrentUser get = mock(GetCurrentUser.class);
    when(provision.execute()).thenReturn(Uni.createFrom().item(new ProvisionedUser(USER, true)));

    Response response = new CurrentUserResource(provision, get).provision().await().indefinitely();

    assertEquals(201, response.getStatus());
    assertEquals("no-store", response.getHeaderString("Cache-Control"));
    assertInstanceOf(CurrentUserResponse.class, response.getEntity());
    CurrentUserResponse body = (CurrentUserResponse) response.getEntity();
    assertEquals(USER.id(), body.id());
    assertEquals("Organizer", body.displayName());
  }

  @Test
  void mapsRepeatedProvisionToOkResponse() {
    ProvisionCurrentUser provision = mock(ProvisionCurrentUser.class);
    GetCurrentUser get = mock(GetCurrentUser.class);
    when(provision.execute()).thenReturn(Uni.createFrom().item(new ProvisionedUser(USER, false)));

    Response response = new CurrentUserResource(provision, get).provision().await().indefinitely();

    assertEquals(200, response.getStatus());
  }

  @Test
  void mapsExistingAndMissingCurrentUsersToReadOnlyResponses() {
    ProvisionCurrentUser provision = mock(ProvisionCurrentUser.class);
    GetCurrentUser get = mock(GetCurrentUser.class);
    CurrentUserResource resource = new CurrentUserResource(provision, get);

    when(get.execute()).thenReturn(Uni.createFrom().item(Optional.of(USER)));
    Response found = resource.getCurrent().await().indefinitely();
    assertEquals(200, found.getStatus());
    assertEquals("no-store", found.getHeaderString("Cache-Control"));

    when(get.execute()).thenReturn(Uni.createFrom().item(Optional.empty()));
    Response missing = resource.getCurrent().await().indefinitely();
    assertEquals(404, missing.getStatus());
    assertEquals("no-store", missing.getHeaderString("Cache-Control"));
  }
}
