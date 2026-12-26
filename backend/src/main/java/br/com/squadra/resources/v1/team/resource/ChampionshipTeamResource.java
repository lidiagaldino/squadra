package br.com.squadra.resources.v1.team.resource;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.application.team.TeamFailure;
import br.com.squadra.application.team.command.TeamCommands;
import br.com.squadra.application.team.query.TeamQueries;
import br.com.squadra.domain.team.InvalidTeamException;
import br.com.squadra.domain.team.InvalidTeamQueryException;
import br.com.squadra.resources.http.EntityTags;
import br.com.squadra.resources.http.IfMatchParser;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.team.request.TeamCreateRequest;
import br.com.squadra.resources.v1.team.request.TeamPatchRequest;
import br.com.squadra.resources.v1.team.request.TeamRemovalRequest;
import br.com.squadra.resources.v1.team.response.TeamListResponse;
import br.com.squadra.resources.v1.team.response.TeamResponse;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.OptimisticLockException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.util.UUID;
import org.hibernate.StaleStateException;

@Path("/api/v1/championships/{championshipId}")
@ApplicationScoped
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipTeamResource {

  private final TeamCommands commands;
  private final TeamQueries queries;
  private final SecurityIdentity securityIdentity;
  private final ObjectMapper objectMapper;

  @Inject
  public ChampionshipTeamResource(
      TeamCommands commands,
      TeamQueries queries,
      SecurityIdentity securityIdentity,
      ObjectMapper objectMapper) {
    this.commands = commands;
    this.queries = queries;
    this.securityIdentity = securityIdentity;
    this.objectMapper = objectMapper;
  }

  @GET
  @Path("teams")
  public Uni<Response> list(
      @PathParam("championshipId") String championshipId,
      @QueryParam("categoryId") String categoryId,
      @QueryParam("limit") Integer limit,
      @QueryParam("cursor") String cursor,
      @QueryParam("q") String query,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID championship = parseUuid(championshipId);
    UUID category = categoryId == null ? null : parseUuid(categoryId);
    if (championship == null) {
      return Uni.createFrom().item(notFound());
    }
    if (categoryId != null && category == null) {
      return Uni.createFrom().item(problem(400, "Requisição inválida"));
    }
    String searchQuery =
        uriInfo.getQueryParameters().containsKey("q") ? (query == null ? "" : query) : null;
    return queries
        .list(championship, category, limit, cursor, searchQuery)
        .map(page ->
            Response.ok(TeamListResponse.from(page)).header("Cache-Control", "no-store").build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("categories/{categoryId}/teams")
  public Uni<Response> create(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      String requestBody,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    if (championship == null || category == null) return Uni.createFrom().item(notFound());
    final TeamCreateRequest request;
    try {
      request = TeamCreateRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(problem(400, "Requisição inválida"));
    }
    return commands
        .create(championship, category, request.name(), request.justification())
        .map(team ->
            Response.created(uriInfo.getAbsolutePathBuilder().path(team.id().toString()).build())
                .entity(TeamResponse.from(team))
                .header("ETag", EntityTags.quoteVersion(team.version()))
                .header("Cache-Control", "no-store")
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @GET
  @Path("categories/{categoryId}/teams/{teamId}")
  public Uni<Response> get(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    if (championship == null || category == null || team == null)
      return Uni.createFrom().item(notFound());
    return queries
        .get(championship, category, team)
        .map(value -> teamResponse(value, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @PATCH
  @Path("categories/{categoryId}/teams/{teamId}")
  public Uni<Response> update(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    if (championship == null || category == null || team == null)
      return Uni.createFrom().item(notFound());
    final TeamPatchRequest request;
    try {
      request = TeamPatchRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(problem(400, "Requisição inválida"));
    }
    return commands
        .update(
            championship,
            category,
            team,
            IfMatchParser.parse(ifMatch),
            request.nameSupplied(),
            request.name(),
            request.justification())
        .map(value -> teamResponse(value, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("categories/{categoryId}/teams/{teamId}/removal")
  public Uni<Response> remove(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    if (championship == null || category == null || team == null)
      return Uni.createFrom().item(notFound());
    final TeamRemovalRequest request;
    try {
      request = TeamRemovalRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(problem(400, "Requisição inválida"));
    }
    return commands
        .delete(championship, category, team, IfMatchParser.parse(ifMatch), request.justification())
        .map(ignored -> Response.noContent().header("Cache-Control", "no-store").build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response teamResponse(br.com.squadra.domain.team.Team team, int status) {
    return Response.status(status)
        .entity(TeamResponse.from(team))
        .header("ETag", EntityTags.quoteVersion(team.version()))
        .header("Cache-Control", "no-store")
        .build();
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException
        || failure instanceof ChampionshipNotFoundException
        || isTeamFailure(failure, TeamFailure.Code.NOT_FOUND)
        || isTeamFailure(failure, TeamFailure.Code.CATEGORY_NOT_FOUND)) {
      return notFound();
    }
    if (failure instanceof InsufficientChampionshipPermissionException) {
      return problem(403, "Acesso negado");
    }
    if (failure instanceof MissingMembershipPreconditionException) {
      return problem(428, "Pré-condição obrigatória");
    }
    if (failure instanceof InvalidMembershipPreconditionException) {
      return problem(400, "Pré-condição inválida");
    }
    if (isTeamFailure(failure, TeamFailure.Code.VERSION_STALE)
        || isOptimisticLockFailure(failure)) {
      return problem(412, "Pré-condição não atendida");
    }
    if (isTeamFailure(failure, TeamFailure.Code.NAME_ALREADY_EXISTS)) {
      return problem(409, "Equipe já cadastrada nesta categoria", "TEAM_NAME_ALREADY_EXISTS");
    }
    if (isTeamFailure(failure, TeamFailure.Code.HAS_DEPENDENCIES)) {
      return problem(409, "Equipe possui registros vinculados", "TEAM_HAS_DEPENDENCIES");
    }
    if (failure instanceof InvalidTeamException
        || isTeamFailure(failure, TeamFailure.Code.INVALID_JUSTIFICATION)) {
      return problem(422, "Alteração inválida");
    }
    if (failure instanceof InvalidTeamQueryException
        || isTeamFailure(failure, TeamFailure.Code.INVALID_QUERY)
        || isTeamFailure(failure, TeamFailure.Code.INVALID_CURSOR)
        || isTeamFailure(failure, TeamFailure.Code.INVALID_PAGE_SIZE)
        || failure instanceof TeamFailure
        || failure instanceof IllegalArgumentException) {
      return problem(400, "Requisição inválida");
    }
    return problem(500, "Falha nas equipes");
  }

  private boolean isTeamFailure(Throwable failure, TeamFailure.Code code) {
    return failure instanceof TeamFailure teamFailure && teamFailure.code() == code;
  }

  private boolean isOptimisticLockFailure(Throwable failure) {
    Throwable current = failure;
    while (current != null) {
      if (current instanceof OptimisticLockException || current instanceof StaleStateException)
        return true;
      current = current.getCause();
    }
    return false;
  }

  private UUID parseUuid(String value) {
    try {
      UUID parsed = UUID.fromString(value);
      return parsed.toString().equals(value) ? parsed : null;
    } catch (IllegalArgumentException | NullPointerException exception) {
      return null;
    }
  }

  private Response notFound() {
    return problem(404, "Equipe, categoria ou campeonato não encontrado");
  }

  private Response problem(int status, String title) {
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(ProblemDetails.of(status, title, "Não foi possível concluir a operação."))
        .build();
  }

  private Response problem(int status, String title, String code) {
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(ProblemDetails.of(status, title, "Revise os dados e tente novamente.", code))
        .build();
  }
}
