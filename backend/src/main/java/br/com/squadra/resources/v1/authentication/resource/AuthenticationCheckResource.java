package br.com.squadra.resources.v1.authentication.resource;

import br.com.squadra.resources.v1.authentication.response.AuthenticationCheckResponse;
import io.quarkus.security.Authenticated;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

@Path("/api/v1/auth/check")
@Authenticated
public class AuthenticationCheckResource {

  @GET
  @Produces(MediaType.APPLICATION_JSON)
  public Uni<AuthenticationCheckResponse> check() {
    return Uni.createFrom().item(new AuthenticationCheckResponse(true));
  }
}
