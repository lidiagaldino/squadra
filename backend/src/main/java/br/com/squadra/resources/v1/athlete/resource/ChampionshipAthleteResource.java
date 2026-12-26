package br.com.squadra.resources.v1.athlete.resource;

import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.InvalidAthleteRequestException;
import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.athlete.command.ChangeAthletePublicDisclosure;
import br.com.squadra.application.athlete.command.RegisterAthlete;
import br.com.squadra.application.athlete.command.RemoveAthlete;
import br.com.squadra.application.athlete.command.UpdateAthlete;
import br.com.squadra.application.athlete.query.GetChampionshipAthlete;
import br.com.squadra.application.athlete.query.ListChampionshipAthletes;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.application.roster.query.RosterQueries;
import br.com.squadra.domain.athlete.InvalidAthleteException;
import br.com.squadra.domain.athlete.InvalidAthleteQueryException;
import br.com.squadra.resources.http.EntityTags;
import br.com.squadra.resources.http.IfMatchParser;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.athlete.request.AthleteCreateRequest;
import br.com.squadra.resources.v1.athlete.request.AthletePatchRequest;
import br.com.squadra.resources.v1.athlete.request.AthletePublicAuthorizationPatchRequest;
import br.com.squadra.resources.v1.athlete.request.AthleteRemovalRequest;
import br.com.squadra.resources.v1.athlete.response.AthleteAssociationResponse;
import br.com.squadra.resources.v1.athlete.response.AthleteListResponse;
import br.com.squadra.resources.v1.athlete.response.AthletePublicAuthorizationResponse;
import br.com.squadra.resources.v1.athlete.response.AthleteResponse;
import br.com.squadra.resources.v1.athlete.response.PotentialDuplicateAthleteProblem;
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

@Path("/api/v1/championships/{championshipId}/athletes")
@ApplicationScoped
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipAthleteResource {

  private final ListChampionshipAthletes listAthletes;
  private final GetChampionshipAthlete getAthlete;
  private final RegisterAthlete registerAthlete;
  private final UpdateAthlete updateAthlete;
  private final RemoveAthlete removeAthlete;
  private final ChangeAthletePublicDisclosure changePublicDisclosure;
  private final RosterQueries rosters;
  private final SecurityIdentity securityIdentity;
  private final ObjectMapper objectMapper;

  @Inject
  public ChampionshipAthleteResource(
      ListChampionshipAthletes listAthletes,
      GetChampionshipAthlete getAthlete,
      RegisterAthlete registerAthlete,
      UpdateAthlete updateAthlete,
      RemoveAthlete removeAthlete,
      ChangeAthletePublicDisclosure changePublicDisclosure,
      RosterQueries rosters,
      SecurityIdentity securityIdentity,
      ObjectMapper objectMapper) {
    this.listAthletes = listAthletes;
    this.getAthlete = getAthlete;
    this.registerAthlete = registerAthlete;
    this.updateAthlete = updateAthlete;
    this.removeAthlete = removeAthlete;
    this.changePublicDisclosure = changePublicDisclosure;
    this.rosters = rosters;
    this.securityIdentity = securityIdentity;
    this.objectMapper = objectMapper;
  }

  @GET
  public Uni<Response> list(
      @PathParam("championshipId") String championshipId,
      @QueryParam("limit") Integer limit,
      @QueryParam("cursor") String cursor,
      @QueryParam("q") String query,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID parsed = parseUuid(championshipId);
    if (parsed == null) return Uni.createFrom().item(notFound());
    String searchQuery =
        uriInfo.getQueryParameters().containsKey("q") ? (query == null ? "" : query) : null;
    return listAthletes
        .execute(parsed, limit, cursor, searchQuery)
        .flatMap(page ->
            rosters
                .currentAssociations(
                    parsed, page.items().stream().map(value -> value.id()).toList())
                .map(associations ->
                    Response.ok(AthleteListResponse.from(page, associations))
                        .header("Cache-Control", "no-store")
                        .build()))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  public Uni<Response> create(
      @PathParam("championshipId") String championshipId,
      String requestBody,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID parsed = parseUuid(championshipId);
    if (parsed == null) return Uni.createFrom().item(notFound());
    final AthleteCreateRequest request;
    try {
      request = AthleteCreateRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return registerAthlete
        .execute(
            parsed, request.fullName(), request.confirmEquivalentName(), request.justification())
        .map(athlete -> {
          AthleteResponse response = AthleteResponse.from(athlete);
          return Response.created(
                  uriInfo.getAbsolutePathBuilder().path(athlete.id().toString()).build())
              .entity(response)
              .header("ETag", EntityTags.quoteVersion(athlete.version()))
              .header("Cache-Control", "no-store")
              .build();
        })
        .onFailure(PotentialDuplicateAthleteException.class)
        .recoverWithUni(duplicate -> duplicateResponse(parsed, duplicate))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @GET
  @Path("{athleteId}")
  public Uni<Response> get(
      @PathParam("championshipId") String championshipId,
      @PathParam("athleteId") String athleteId) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID championship = parseUuid(championshipId);
    UUID athlete = parseUuid(athleteId);
    if (championship == null || athlete == null) return Uni.createFrom().item(notFound());
    return getAthlete
        .execute(championship, athlete)
        .flatMap(value ->
            rosters
                .currentAssociations(championship, List.of(athlete))
                .map(associations ->
                    athleteResponse(
                        value,
                        200,
                        associations.getOrDefault(athlete, List.of()).stream()
                            .map(AthleteAssociationResponse::from)
                            .toList())))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @PATCH
  @Path("{athleteId}")
  public Uni<Response> update(
      @PathParam("championshipId") String championshipId,
      @PathParam("athleteId") String athleteId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID championship = parseUuid(championshipId);
    UUID athlete = parseUuid(athleteId);
    if (championship == null || athlete == null) return Uni.createFrom().item(notFound());
    final AthletePatchRequest request;
    try {
      request = AthletePatchRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return updateAthlete
        .execute(
            championship,
            athlete,
            IfMatchParser.parse(ifMatch),
            request.fullName(),
            request.confirmEquivalentName(),
            request.justification())
        .flatMap(value ->
            rosters
                .currentAssociations(championship, List.of(athlete))
                .map(associations ->
                    athleteResponse(
                        value,
                        200,
                        associations.getOrDefault(athlete, List.of()).stream()
                            .map(AthleteAssociationResponse::from)
                            .toList())))
        .onFailure(PotentialDuplicateAthleteException.class)
        .recoverWithUni(duplicate -> duplicateResponse(championship, duplicate))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("{athleteId}/removal")
  public Uni<Response> remove(
      @PathParam("championshipId") String championshipId,
      @PathParam("athleteId") String athleteId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID championship = parseUuid(championshipId);
    UUID athlete = parseUuid(athleteId);
    if (championship == null || athlete == null) return Uni.createFrom().item(notFound());
    final AthleteRemovalRequest request;
    try {
      request = AthleteRemovalRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return removeAthlete
        .execute(championship, athlete, IfMatchParser.parse(ifMatch), request.justification())
        .map(ignored -> Response.noContent().header("Cache-Control", "no-store").build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @PATCH
  @Path("{athleteId}/public-authorization")
  public Uni<Response> updatePublicAuthorization(
      @PathParam("championshipId") String championshipId,
      @PathParam("athleteId") String athleteId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID championship = parseUuid(championshipId);
    UUID athlete = parseUuid(athleteId);
    if (championship == null || athlete == null) return Uni.createFrom().item(notFound());
    final AthletePublicAuthorizationPatchRequest request;
    try {
      request = AthletePublicAuthorizationPatchRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return changePublicDisclosure
        .execute(
            championship,
            athlete,
            IfMatchParser.parse(ifMatch),
            request.authorized(),
            request.attestsAdultEligibility(),
            request.attestsAuthorizationObtained(),
            request.justification())
        .map(value ->
            Response.ok(
                    new AthletePublicAuthorizationResponse(
                        value.id(), value.publicRosterAuthorized(), value.version()))
                .header("ETag", EntityTags.quoteVersion(value.version()))
                .header("Cache-Control", "no-store")
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response athleteResponse(br.com.squadra.domain.athlete.Athlete athlete, int status) {
    return athleteResponse(athlete, status, java.util.List.of());
  }

  private Response athleteResponse(
      br.com.squadra.domain.athlete.Athlete athlete,
      int status,
      java.util.List<AthleteAssociationResponse> currentAssociations) {
    return Response.status(status)
        .entity(AthleteResponse.from(athlete, currentAssociations))
        .header("ETag", EntityTags.quoteVersion(athlete.version()))
        .header("Cache-Control", "no-store")
        .build();
  }

  private Uni<Response> duplicateResponse(
      UUID championshipId, PotentialDuplicateAthleteException failure) {
    java.util.List<UUID> candidateIds =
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
        || isAthleteFailure(failure, AthleteFailure.Code.NOT_FOUND)) {
      return notFound();
    }
    if (failure instanceof InsufficientChampionshipPermissionException) {
      return problem(403, "Acesso negado", "INSUFFICIENT_CHAMPIONSHIP_PERMISSION");
    }
    if (failure instanceof MissingMembershipPreconditionException) {
      return problem(428, "Pré-condição obrigatória", "IF_MATCH_REQUIRED");
    }
    if (failure instanceof InvalidMembershipPreconditionException) {
      return problem(400, "Pré-condição inválida", "IF_MATCH_INVALID");
    }
    if (isAthleteFailure(failure, AthleteFailure.Code.VERSION_STALE)
        || isOptimisticLockFailure(failure)) {
      return problem(412, "Pré-condição não atendida", "ATHLETE_VERSION_STALE");
    }
    if (failure instanceof PotentialDuplicateAthleteException duplicate) {
      return Response.status(409)
          .type("application/problem+json")
          .header("Cache-Control", "no-store")
          .entity(PotentialDuplicateAthleteProblem.from(duplicate))
          .build();
    }
    if (isAthleteFailure(failure, AthleteFailure.Code.INVALID_PUBLIC_AUTHORIZATION_ATTESTATION)) {
      return problem(
          400,
          "Confirmação de elegibilidade e autorização obrigatória",
          "PUBLIC_AUTHORIZATION_ATTESTATION_REQUIRED");
    }
    if (isAthleteFailure(failure, AthleteFailure.Code.HAS_DEPENDENCIES)) {
      return problem(409, "Atleta possui vínculos ou dependências", "ATHLETE_HAS_DEPENDENCIES");
    }
    if (failure instanceof InvalidAthleteException
        || failure instanceof InvalidAthleteQueryException
        || failure instanceof InvalidAthleteRequestException
        || isAthleteFailure(failure, AthleteFailure.Code.INVALID_JUSTIFICATION)) {
      return invalidRequest();
    }
    if (failure instanceof AthleteFailure) return invalidRequest();
    if (failure instanceof IllegalArgumentException) return invalidRequest();
    return problem(500, "Falha na gestão de atletas", "ATHLETE_OPERATION_FAILED");
  }

  private boolean isAthleteFailure(Throwable failure, AthleteFailure.Code code) {
    return failure instanceof AthleteFailure athleteFailure && athleteFailure.code() == code;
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

  private Response unauthenticated() {
    return problem(401, "Não autenticada", "UNAUTHENTICATED");
  }

  private Response notFound() {
    return problem(404, "Atleta ou campeonato não encontrado", "ATHLETE_NOT_FOUND");
  }

  private Response invalidRequest() {
    return problem(400, "Requisição inválida", "INVALID_ATHLETE_REQUEST");
  }

  private Response problem(int status, String title, String code) {
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(ProblemDetails.of(status, title, "Não foi possível concluir a operação.", code))
        .build();
  }
}
