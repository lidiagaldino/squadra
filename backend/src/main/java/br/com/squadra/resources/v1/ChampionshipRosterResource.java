package br.com.squadra.resources.v1;

import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.application.roster.ManageChampionshipRosters;
import br.com.squadra.application.roster.RosterFailure;
import br.com.squadra.domain.athlete.InvalidAthleteException;
import br.com.squadra.domain.roster.InvalidTeamRosterMembershipException;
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
import java.util.List;
import java.util.UUID;
import org.hibernate.StaleStateException;

@Path("/api/v1/championships/{championshipId}")
@ApplicationScoped
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipRosterResource {

  private final ManageChampionshipRosters rosters;
  private final SecurityIdentity securityIdentity;
  private final ObjectMapper objectMapper;

  @Inject
  public ChampionshipRosterResource(
      ManageChampionshipRosters rosters,
      SecurityIdentity securityIdentity,
      ObjectMapper objectMapper) {
    this.rosters = rosters;
    this.securityIdentity = securityIdentity;
    this.objectMapper = objectMapper;
  }

  @GET
  @Path("categories/{categoryId}/teams/{teamId}/roster")
  public Uni<Response> list(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      @QueryParam("limit") Integer limit,
      @QueryParam("cursor") String cursor,
      @QueryParam("q") String query,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "UNAUTHENTICATED"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    if (championship == null || category == null || team == null) {
      return Uni.createFrom().item(notFound());
    }
    String searchQuery =
        uriInfo.getQueryParameters().containsKey("q") ? (query == null ? "" : query) : null;
    return rosters
        .list(championship, category, team, limit, cursor, searchQuery)
        .map(page ->
            Response.ok(RosterListResponse.from(page)).header("Cache-Control", "no-store").build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("categories/{categoryId}/teams/{teamId}/roster")
  public Uni<Response> add(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      String requestBody,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "UNAUTHENTICATED"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    if (championship == null || category == null || team == null) {
      return Uni.createFrom().item(notFound());
    }
    final RosterAddRequest request;
    try {
      request = RosterAddRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return rosters
        .add(
            championship,
            category,
            team,
            request.athleteId(),
            request.shirtNumber(),
            request.justification())
        .map(membership -> created(uriInfo, championship, category, team, membership))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("categories/{categoryId}/teams/{teamId}/roster/athletes")
  public Uni<Response> createAndAdd(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      String requestBody,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "UNAUTHENTICATED"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    if (championship == null || category == null || team == null) {
      return Uni.createFrom().item(notFound());
    }
    final RosterCreateAthleteRequest request;
    try {
      request = RosterCreateAthleteRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return rosters
        .createAndAdd(
            championship,
            category,
            team,
            request.fullName(),
            request.shirtNumber(),
            request.confirmEquivalentName(),
            request.justification())
        .map(membership -> created(uriInfo, championship, category, team, membership))
        .onFailure(PotentialDuplicateAthleteException.class)
        .recoverWithUni(duplicate -> duplicateResponse(championship, duplicate))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @GET
  @Path("categories/{categoryId}/teams/{teamId}/roster/{membershipId}")
  public Uni<Response> get(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      @PathParam("membershipId") String membershipId) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "UNAUTHENTICATED"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    UUID membership = parseUuid(membershipId);
    if (championship == null || category == null || team == null || membership == null) {
      return Uni.createFrom().item(notFound());
    }
    return rosters
        .get(championship, category, team, membership)
        .map(value -> membershipDetailsResponse(value, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @PATCH
  @Path("categories/{categoryId}/teams/{teamId}/roster/{membershipId}")
  public Uni<Response> update(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      @PathParam("membershipId") String membershipId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "UNAUTHENTICATED"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    UUID membership = parseUuid(membershipId);
    if (championship == null || category == null || team == null || membership == null) {
      return Uni.createFrom().item(notFound());
    }
    final RosterPatchRequest request;
    try {
      request = RosterPatchRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return rosters
        .update(
            championship,
            category,
            team,
            membership,
            ifMatch,
            request.shirtNumberSupplied(),
            request.shirtNumber(),
            request.justification())
        .map(value -> membershipResponse(value, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("categories/{categoryId}/teams/{teamId}/roster/{membershipId}/removal")
  public Uni<Response> remove(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      @PathParam("membershipId") String membershipId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "UNAUTHENTICATED"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    UUID membership = parseUuid(membershipId);
    if (championship == null || category == null || team == null || membership == null) {
      return Uni.createFrom().item(notFound());
    }
    final RosterRemovalRequest request;
    try {
      request = RosterRemovalRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return rosters
        .remove(championship, category, team, membership, ifMatch, request.justification())
        .map(value -> membershipResponse(value, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("categories/{categoryId}/teams/{teamId}/roster/{membershipId}/transfer")
  public Uni<Response> transfer(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @PathParam("teamId") String teamId,
      @PathParam("membershipId") String membershipId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "UNAUTHENTICATED"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    UUID team = parseUuid(teamId);
    UUID membership = parseUuid(membershipId);
    if (championship == null || category == null || team == null || membership == null) {
      return Uni.createFrom().item(notFound());
    }
    final RosterTransferRequest request;
    try {
      request = RosterTransferRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return rosters
        .transfer(
            championship,
            category,
            team,
            membership,
            ifMatch,
            request.targetTeamId(),
            request.shirtNumber(),
            request.justification())
        .map(value -> created(uriInfo, championship, category, value.teamId(), value))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response created(
      UriInfo uriInfo,
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      br.com.squadra.domain.roster.TeamRosterMembership membership) {
    return Response.created(
            membershipLocation(uriInfo, championshipId, categoryId, teamId, membership.id())
                .build())
        .entity(RosterMembershipResponse.from(membership))
        .header("ETag", ChampionshipDetailsResource.quoteVersion(membership.version()))
        .header("Cache-Control", "no-store")
        .build();
  }

  private jakarta.ws.rs.core.UriBuilder membershipLocation(
      UriInfo uriInfo, UUID championshipId, UUID categoryId, UUID teamId, UUID membershipId) {
    return uriInfo
        .getBaseUriBuilder()
        .path("api/v1/championships")
        .path(championshipId.toString())
        .path("categories")
        .path(categoryId.toString())
        .path("teams")
        .path(teamId.toString())
        .path("roster")
        .path(membershipId.toString());
  }

  private Response membershipResponse(
      br.com.squadra.domain.roster.TeamRosterMembership membership, int status) {
    return Response.status(status)
        .entity(RosterMembershipResponse.from(membership))
        .header("ETag", ChampionshipDetailsResource.quoteVersion(membership.version()))
        .header("Cache-Control", "no-store")
        .build();
  }

  private Response membershipDetailsResponse(
      br.com.squadra.application.roster.RosterMembershipDetails details, int status) {
    return Response.status(status)
        .entity(RosterMembershipDetailsResponse.from(details))
        .header("ETag", ChampionshipDetailsResource.quoteVersion(details.membership().version()))
        .header("Cache-Control", "no-store")
        .build();
  }

  private Uni<Response> duplicateResponse(
      UUID championshipId, PotentialDuplicateAthleteException failure) {
    List<UUID> candidateIds =
        failure.candidates().stream().map(candidate -> candidate.id()).toList();
    return rosters
        .currentAssociations(championshipId, candidateIds)
        .map(associations ->
            Response.status(409)
                .type("application/problem+json")
                .header("Cache-Control", "no-store")
                .entity(PotentialDuplicateAthleteProblem.from(failure, associations))
                .build());
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException
        || failure instanceof ChampionshipNotFoundException
        || isRosterFailure(failure, RosterFailure.Code.NOT_FOUND)) {
      return notFound();
    }
    if (failure instanceof InsufficientChampionshipPermissionException) {
      return problem(403, "INSUFFICIENT_CHAMPIONSHIP_PERMISSION");
    }
    if (failure instanceof MissingMembershipPreconditionException) {
      return problem(428, "IF_MATCH_REQUIRED");
    }
    if (failure instanceof InvalidMembershipPreconditionException) {
      return problem(400, "IF_MATCH_INVALID");
    }
    if (isRosterFailure(failure, RosterFailure.Code.VERSION_STALE)
        || isOptimisticLockFailure(failure)) {
      return problem(412, "ROSTER_MEMBERSHIP_VERSION_STALE");
    }
    if (isRosterFailure(failure, RosterFailure.Code.ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY)) {
      return problem(409, "ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY");
    }
    if (isRosterFailure(failure, RosterFailure.Code.SHIRT_NUMBER_ALREADY_ASSIGNED)) {
      return problem(409, "SHIRT_NUMBER_ALREADY_ASSIGNED");
    }
    if (isRosterFailure(failure, RosterFailure.Code.MEMBERSHIP_INACTIVE)) {
      return problem(409, "ROSTER_MEMBERSHIP_INACTIVE");
    }
    if (isRosterFailure(failure, RosterFailure.Code.INVALID_TRANSFER_TARGET)) {
      return problem(409, "ROSTER_TRANSFER_TARGET_INVALID");
    }
    if (failure instanceof InvalidAthleteException
        || failure instanceof InvalidTeamRosterMembershipException
        || isRosterFailure(failure, RosterFailure.Code.INVALID_SHIRT_NUMBER)
        || isRosterFailure(failure, RosterFailure.Code.INVALID_JUSTIFICATION)
        || isRosterFailure(failure, RosterFailure.Code.INVALID_QUERY)
        || isRosterFailure(failure, RosterFailure.Code.INVALID_PAGE_SIZE)
        || isRosterFailure(failure, RosterFailure.Code.INVALID_CURSOR)
        || failure instanceof IllegalArgumentException) {
      return invalidRequest();
    }
    return problem(500, "ROSTER_OPERATION_FAILED");
  }

  private boolean isRosterFailure(Throwable failure, RosterFailure.Code code) {
    return failure instanceof RosterFailure rosterFailure && rosterFailure.code() == code;
  }

  private boolean isOptimisticLockFailure(Throwable failure) {
    Throwable current = failure;
    while (current != null) {
      if (current instanceof OptimisticLockException || current instanceof StaleStateException) {
        return true;
      }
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
    return problem(404, "ROSTER_RESOURCE_NOT_FOUND");
  }

  private Response invalidRequest() {
    return problem(400, "INVALID_ROSTER_REQUEST");
  }

  private Response problem(int status, String code) {
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(
            ProblemDetails.of(status, title(status), "Não foi possível concluir a operação.", code))
        .build();
  }

  private String title(int status) {
    return switch (status) {
      case 400 -> "Requisição inválida";
      case 401 -> "Não autenticada";
      case 403 -> "Acesso negado";
      case 404 -> "Atleta ou vínculo de equipe não encontrado";
      case 409 -> "Conflito no elenco";
      case 412 -> "Pré-condição não atendida";
      case 428 -> "Pré-condição obrigatória";
      default -> "Falha na gestão do elenco";
    };
  }
}
