package br.com.squadra.resources.v1.championship.resource;

import br.com.squadra.application.championship.InvalidChampionshipCursorException;
import br.com.squadra.application.championship.InvalidChampionshipPageSizeException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.query.ListChampionships;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.championship.response.ChampionshipListResponse;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

@Path("/api/v1/championships")
@ApplicationScoped
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipQueryResource {

  private final ListChampionships listChampionships;
  private final SecurityIdentity securityIdentity;

  @Inject
  public ChampionshipQueryResource(
      ListChampionships listChampionships, SecurityIdentity securityIdentity) {
    this.listChampionships = listChampionships;
    this.securityIdentity = securityIdentity;
  }

  @GET
  public Uni<Response> list(
      @QueryParam("limit") Integer limit, @QueryParam("cursor") String cursor) {
    if (securityIdentity.isAnonymous()) {
      return Uni.createFrom()
          .item(problem(401, "Não autenticada", "Autentique-se para continuar."));
    }
    return listChampionships
        .execute(limit, cursor)
        .map(page ->
            Response.ok(ChampionshipListResponse.from(page))
                .header("Cache-Control", "no-store")
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof InvalidChampionshipCursorException
        || failure instanceof InvalidChampionshipPageSizeException) {
      return problem(400, "Requisição inválida", "Verifique os parâmetros de paginação.");
    }
    if (failure instanceof LocalIdentityNotProvisionedException) {
      return problem(
          404,
          "Identidade local não encontrada",
          "Provisione sua identidade antes de consultar campeonatos.");
    }
    return problem(500, "Falha ao listar campeonatos", "Não foi possível carregar a lista agora.");
  }

  private Response problem(int status, String title, String detail) {
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(ProblemDetails.of(status, title, detail))
        .build();
  }
}
