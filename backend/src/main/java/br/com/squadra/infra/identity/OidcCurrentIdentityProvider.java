package br.com.squadra.infra.identity;

import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.jwt.JsonWebToken;

@RequestScoped
public class OidcCurrentIdentityProvider implements CurrentIdentityProvider {

  private final JsonWebToken token;

  @Inject
  public OidcCurrentIdentityProvider(JsonWebToken token) {
    this.token = token;
  }

  @Override
  public AuthenticatedIdentity currentIdentity() {
    return new AuthenticatedIdentity(
        token.getIssuer(),
        token.getSubject(),
        optionalStringClaim("email"),
        optionalStringClaim("name"));
  }

  private String optionalStringClaim(String name) {
    Object claim = token.getClaim(name);
    return claim instanceof String value ? value : null;
  }
}
