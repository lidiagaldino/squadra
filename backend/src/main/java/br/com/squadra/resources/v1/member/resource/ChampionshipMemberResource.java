package br.com.squadra.resources.v1.member.resource;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidChampionshipCursorException;
import br.com.squadra.application.championship.InvalidChampionshipPageSizeException;
import br.com.squadra.application.championship.InvalidMembershipChangeException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipNotFoundException;
import br.com.squadra.application.championship.MembershipVersionConflictException;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.application.championship.OwnerMembershipImmutableException;
import br.com.squadra.application.championship.member.command.ChampionshipMemberCommands;
import br.com.squadra.application.championship.member.query.ChampionshipMemberQueries;
import br.com.squadra.resources.http.EntityTags;
import br.com.squadra.resources.http.IfMatchParser;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.member.request.ChampionshipMemberChangeRequest;
import br.com.squadra.resources.v1.member.response.ChampionshipMemberListResponse;
import br.com.squadra.resources.v1.member.response.ChampionshipMemberResponse;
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
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.Set;
import java.util.UUID;
import org.hibernate.StaleStateException;

@Path("/api/v1/championships/{championshipId}/members")
@ApplicationScoped
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipMemberResource {

  private final ChampionshipMemberCommands commands;
  private final ChampionshipMemberQueries queries;
  private final SecurityIdentity securityIdentity;
  private final ObjectMapper objectMapper;

  @Inject
  public ChampionshipMemberResource(
      ChampionshipMemberCommands commands,
      ChampionshipMemberQueries queries,
      SecurityIdentity securityIdentity,
      ObjectMapper objectMapper) {
    this.commands = commands;
    this.queries = queries;
    this.securityIdentity = securityIdentity;
    this.objectMapper = objectMapper;
  }

  @GET
  public Uni<Response> list(
      @PathParam("championshipId") String championshipId,
      @QueryParam("limit") Integer limit,
      @QueryParam("cursor") String cursor) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID parsed = parseUuid(championshipId);
    if (parsed == null) return Uni.createFrom().item(notFound());
    return queries
        .list(parsed, limit, cursor)
        .map(page ->
            Response.ok(ChampionshipMemberListResponse.from(page))
                .header("Cache-Control", "no-store")
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @GET
  @Path("me")
  public Uni<Response> me(@PathParam("championshipId") String championshipId) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID parsed = parseUuid(championshipId);
    if (parsed == null) return Uni.createFrom().item(notFound());
    return queries
        .me(parsed)
        .map(summary -> memberResponse(summary, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @GET
  @Path("{memberUserId}")
  public Uni<Response> get(
      @PathParam("championshipId") String championshipId,
      @PathParam("memberUserId") String memberUserId) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID championship = parseUuid(championshipId);
    UUID target = parseUuid(memberUserId);
    if (championship == null || target == null) return Uni.createFrom().item(notFound());
    return queries
        .get(championship, target)
        .map(summary -> memberResponse(summary, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @PUT
  @Path("{memberUserId}/permissions")
  public Uni<Response> updatePermissions(
      @PathParam("championshipId") String championshipId,
      @PathParam("memberUserId") String memberUserId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID championship = parseUuid(championshipId);
    UUID target = parseUuid(memberUserId);
    if (championship == null || target == null) return Uni.createFrom().item(notFound());
    final ChampionshipMemberChangeRequest request;
    try {
      request =
          ChampionshipMemberChangeRequest.parsePermissions(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    } catch (InvalidMembershipChangeException exception) {
      return Uni.createFrom().item(invalidChange());
    }
    return commands
        .updatePermissions(
            championship,
            target,
            IfMatchParser.parse(ifMatch),
            Set.copyOf(request.permissions()),
            request.justification())
        .map(summary -> memberResponse(summary, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("{memberUserId}/removal")
  public Uni<Response> remove(
      @PathParam("championshipId") String championshipId,
      @PathParam("memberUserId") String memberUserId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    UUID championship = parseUuid(championshipId);
    UUID target = parseUuid(memberUserId);
    if (championship == null || target == null) return Uni.createFrom().item(notFound());
    final ChampionshipMemberChangeRequest request;
    try {
      request = ChampionshipMemberChangeRequest.parseRemoval(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(invalidRequest());
    } catch (InvalidMembershipChangeException exception) {
      return Uni.createFrom().item(invalidChange());
    }
    return commands
        .remove(championship, target, IfMatchParser.parse(ifMatch), request.justification())
        .map(ignored -> Response.noContent().header("Cache-Control", "no-store").build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response memberResponse(
      br.com.squadra.application.championship.member.query.model.ChampionshipMemberSummary summary,
      int status) {
    var response = ChampionshipMemberResponse.from(summary);
    return Response.status(status)
        .entity(response)
        .header("ETag", EntityTags.quoteVersion(response.version()))
        .header("Cache-Control", "no-store")
        .build();
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException
        || failure instanceof ChampionshipNotFoundException
        || failure instanceof MembershipNotFoundException) {
      return notFound();
    }
    if (failure instanceof InsufficientChampionshipPermissionException) {
      return problem(
          403,
          "Acesso negado",
          "Somente a proprietária do campeonato pode administrar organizadoras.",
          "INSUFFICIENT_CHAMPIONSHIP_PERMISSION");
    }
    if (failure instanceof MissingMembershipPreconditionException) {
      return problem(428, "Pré-condição obrigatória", "Informe o If-Match da organizadora.");
    }
    if (failure instanceof InvalidMembershipPreconditionException) {
      return problem(400, "Pré-condição inválida", "Informe um If-Match válido.");
    }
    if (failure instanceof MembershipVersionConflictException || isOptimisticLockFailure(failure)) {
      return problem(
          412,
          "Pré-condição não atendida",
          "A associação foi alterada. Consulte a versão atual antes de continuar.",
          "MEMBERSHIP_VERSION_STALE");
    }
    if (failure instanceof OwnerMembershipImmutableException) {
      return problem(
          409, "Conflito de associação", "A proprietária não pode ser removida ou rebaixada.");
    }
    if (failure instanceof InvalidMembershipChangeException) return invalidChange();
    if (failure instanceof InvalidChampionshipCursorException
        || failure instanceof InvalidChampionshipPageSizeException
        || failure instanceof IllegalArgumentException) {
      return invalidRequest();
    }
    return problem(
        500, "Falha na gestão de organizadoras", "Não foi possível concluir a operação agora.");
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
    return problem(401, "Não autenticada", "Autentique-se para continuar.");
  }

  private Response notFound() {
    return problem(
        404, "Organizadora não encontrada", "O campeonato ou associação não está disponível.");
  }

  private Response invalidRequest() {
    return problem(400, "Requisição inválida", "Revise os campos e parâmetros informados.");
  }

  private Response invalidChange() {
    return problem(
        422,
        "Alteração inválida",
        "Informe somente permissões disponíveis e uma justificativa válida.",
        "INVALID_MEMBERSHIP_CHANGE");
  }

  private Response problem(int status, String title, String detail) {
    return problem(status, title, detail, null);
  }

  private Response problem(int status, String title, String detail, String code) {
    var body =
        code == null
            ? ProblemDetails.of(status, title, detail)
            : ProblemDetails.of(status, title, detail, code);
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(body)
        .build();
  }
}
