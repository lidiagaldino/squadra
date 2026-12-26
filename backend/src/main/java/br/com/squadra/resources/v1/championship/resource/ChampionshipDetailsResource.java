package br.com.squadra.resources.v1.championship.resource;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.query.GetChampionshipDetails;
import br.com.squadra.resources.http.EntityTags;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.championship.response.ChampionshipDetailsResponse;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.UUID;

@Path("/api/v1/championships/{id}")
@ApplicationScoped
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipDetailsResource {

  private final GetChampionshipDetails getChampionshipDetails;
  private final SecurityIdentity securityIdentity;

  @Inject
  public ChampionshipDetailsResource(
      GetChampionshipDetails getChampionshipDetails, SecurityIdentity securityIdentity) {
    this.getChampionshipDetails = getChampionshipDetails;
    this.securityIdentity = securityIdentity;
  }

  @GET
  public Uni<Response> get(@PathParam("id") String id) {
    if (securityIdentity.isAnonymous()) {
      return Uni.createFrom()
          .item(problem(401, "Não autenticada", "Autentique-se para continuar."));
    }
    final UUID championshipId;
    try {
      championshipId = UUID.fromString(id);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().item(notFound());
    }
    return getChampionshipDetails
        .execute(championshipId)
        .map(details -> {
          var response = ChampionshipDetailsResponse.from(details);
          return Response.ok(response)
              .header("ETag", EntityTags.quoteVersion(response.version()))
              .header("Cache-Control", "no-store")
              .build();
        })
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException
        || failure instanceof ChampionshipNotFoundException) {
      return notFound();
    }
    return problem(
        500, "Falha ao consultar campeonato", "Não foi possível carregar os detalhes agora.");
  }

  private Response notFound() {
    return problem(404, "Campeonato não encontrado", "O campeonato não está disponível.");
  }

  private Response problem(int status, String title, String detail) {
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(ProblemDetails.of(status, title, detail))
        .build();
  }
}
