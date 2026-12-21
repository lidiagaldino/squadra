package br.com.squadra.resources.v1.user.resource;

import br.com.squadra.application.user.GetCurrentUser;
import br.com.squadra.application.user.ProvisionCurrentUser;
import br.com.squadra.resources.v1.user.response.CurrentUserResponse;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

@Path("/api/v1/me")
@ApplicationScoped
@Produces(MediaType.APPLICATION_JSON)
public class CurrentUserResource {

  private static final String CACHE_CONTROL_HEADER = "Cache-Control";

  private final ProvisionCurrentUser provisionCurrentUser;
  private final GetCurrentUser getCurrentUser;

  @Inject
  public CurrentUserResource(
      ProvisionCurrentUser provisionCurrentUser, GetCurrentUser getCurrentUser) {
    this.provisionCurrentUser = provisionCurrentUser;
    this.getCurrentUser = getCurrentUser;
  }

  @POST
  @Path("/provision")
  @io.quarkus.security.Authenticated
  public Uni<Response> provision() {
    return provisionCurrentUser
        .execute()
        .map(result ->
            Response.status(result.created() ? Response.Status.CREATED : Response.Status.OK)
                .header(CACHE_CONTROL_HEADER, "no-store")
                .entity(CurrentUserResponse.from(result.user()))
                .build());
  }

  @GET
  @io.quarkus.security.Authenticated
  public Uni<Response> getCurrent() {
    return getCurrentUser
        .execute()
        .map(optionalUser ->
            optionalUser
                .map(user ->
                    Response.ok(CurrentUserResponse.from(user))
                        .header(CACHE_CONTROL_HEADER, "no-store")
                        .build())
                .orElseGet(() ->
                    Response.status(Response.Status.NOT_FOUND)
                        .header(CACHE_CONTROL_HEADER, "no-store")
                        .build()));
  }
}
