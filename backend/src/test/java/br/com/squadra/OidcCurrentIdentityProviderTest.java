package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.infra.identity.OidcCurrentIdentityProvider;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.junit.jupiter.api.Test;

class OidcCurrentIdentityProviderTest {

  @Test
  void readsValidatedIdentityAndOptionalStringClaims() {
    JsonWebToken token = mock(JsonWebToken.class);
    when(token.getIssuer()).thenReturn("https://issuer.example/");
    when(token.getSubject()).thenReturn("provider|subject");
    doReturn("organizer@example.test").when(token).getClaim("email");
    doReturn("Organizer").when(token).getClaim("name");

    var identity = new OidcCurrentIdentityProvider(token).currentIdentity();

    assertEquals("https://issuer.example/", identity.issuer());
    assertEquals("provider|subject", identity.subject());
    assertEquals("organizer@example.test", identity.email());
    assertEquals("Organizer", identity.displayName());
  }

  @Test
  void treatsMissingAndNonStringProfileClaimsAsAbsent() {
    JsonWebToken token = mock(JsonWebToken.class);
    when(token.getIssuer()).thenReturn("https://issuer.example/");
    when(token.getSubject()).thenReturn("provider|subject");
    doReturn(27).when(token).getClaim("email");
    doReturn(null).when(token).getClaim("name");

    var identity = new OidcCurrentIdentityProvider(token).currentIdentity();

    assertNull(identity.email());
    assertNull(identity.displayName());
  }
}
