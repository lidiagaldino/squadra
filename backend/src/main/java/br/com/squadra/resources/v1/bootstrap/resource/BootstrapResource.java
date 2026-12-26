package br.com.squadra.resources.v1.bootstrap.resource;

import br.com.squadra.application.bootstrap.query.BootstrapStatusQuery;
import br.com.squadra.resources.v1.bootstrap.response.BootstrapResponse;
import io.smallrye.mutiny.Uni;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

@Path("/api/v1/bootstrap")
public class BootstrapResource {

  private final BootstrapStatusQuery bootstrapStatusQuery;

  @Inject
  public BootstrapResource(BootstrapStatusQuery bootstrapStatusQuery) {
    this.bootstrapStatusQuery = bootstrapStatusQuery;
  }

  @GET
  @Produces(MediaType.APPLICATION_JSON)
  public Uni<BootstrapResponse> getStatus() {
    return bootstrapStatusQuery
        .execute()
        .map(status -> new BootstrapResponse(status.service(), status.status()));
  }
}
