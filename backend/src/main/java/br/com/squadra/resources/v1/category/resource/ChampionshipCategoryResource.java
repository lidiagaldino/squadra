package br.com.squadra.resources.v1.category.resource;

import br.com.squadra.application.category.CategoryFailure;
import br.com.squadra.application.category.command.CategoryCommands;
import br.com.squadra.application.category.query.CategoryQueries;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.domain.category.InvalidCategoryException;
import br.com.squadra.resources.http.EntityTags;
import br.com.squadra.resources.http.IfMatchParser;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.category.request.CategoryCreateRequest;
import br.com.squadra.resources.v1.category.request.CategoryPatchRequest;
import br.com.squadra.resources.v1.category.request.CategoryRemovalRequest;
import br.com.squadra.resources.v1.category.response.CategoryListResponse;
import br.com.squadra.resources.v1.category.response.CategoryResponse;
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

@Path("/api/v1/championships/{championshipId}/categories")
@ApplicationScoped
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipCategoryResource {

  private final CategoryCommands commands;
  private final CategoryQueries queries;
  private final SecurityIdentity securityIdentity;
  private final ObjectMapper objectMapper;

  @Inject
  public ChampionshipCategoryResource(
      CategoryCommands commands,
      CategoryQueries queries,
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
      @QueryParam("cursor") String cursor,
      @QueryParam("q") String query,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID parsed = parseUuid(championshipId);
    if (parsed == null) return Uni.createFrom().item(notFound());
    String searchQuery =
        uriInfo.getQueryParameters().containsKey("q") ? (query == null ? "" : query) : null;
    return queries
        .list(parsed, limit, cursor, searchQuery)
        .map(page ->
            Response.ok(CategoryListResponse.from(page))
                .header("Cache-Control", "no-store")
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  public Uni<Response> create(
      @PathParam("championshipId") String championshipId,
      String requestBody,
      @Context UriInfo uriInfo) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID parsed = parseUuid(championshipId);
    if (parsed == null) return Uni.createFrom().item(notFound());
    final CategoryCreateRequest request;
    try {
      request = CategoryCreateRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(problem(400, "Requisição inválida"));
    }
    return commands
        .create(parsed, request.name(), request.justification())
        .map(category -> {
          CategoryResponse response = CategoryResponse.from(category);
          return Response.created(
                  uriInfo.getAbsolutePathBuilder().path(category.id().toString()).build())
              .entity(response)
              .header("ETag", EntityTags.quoteVersion(category.version()))
              .header("Cache-Control", "no-store")
              .build();
        })
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @GET
  @Path("{categoryId}")
  public Uni<Response> get(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    if (championship == null || category == null) return Uni.createFrom().item(notFound());
    return queries
        .get(championship, category)
        .map(value -> categoryResponse(value, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @PATCH
  @Path("{categoryId}")
  public Uni<Response> update(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    if (championship == null || category == null) return Uni.createFrom().item(notFound());
    final CategoryPatchRequest request;
    try {
      request = CategoryPatchRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(problem(400, "Requisição inválida"));
    }
    return commands
        .update(
            championship,
            category,
            IfMatchParser.parse(ifMatch),
            request.nameSupplied(),
            request.name(),
            request.justification())
        .map(value -> categoryResponse(value, 200))
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("{categoryId}/removal")
  public Uni<Response> remove(
      @PathParam("championshipId") String championshipId,
      @PathParam("categoryId") String categoryId,
      @HeaderParam("If-Match") String ifMatch,
      String requestBody) {
    if (securityIdentity.isAnonymous())
      return Uni.createFrom().item(problem(401, "Não autenticada"));
    UUID championship = parseUuid(championshipId);
    UUID category = parseUuid(categoryId);
    if (championship == null || category == null) return Uni.createFrom().item(notFound());
    final CategoryRemovalRequest request;
    try {
      request = CategoryRemovalRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom().item(problem(400, "Requisição inválida"));
    }
    return commands
        .delete(championship, category, IfMatchParser.parse(ifMatch), request.justification())
        .map(ignored -> Response.noContent().header("Cache-Control", "no-store").build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response categoryResponse(br.com.squadra.domain.category.Category category, int status) {
    return Response.status(status)
        .entity(CategoryResponse.from(category))
        .header("ETag", EntityTags.quoteVersion(category.version()))
        .header("Cache-Control", "no-store")
        .build();
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException
        || failure instanceof ChampionshipNotFoundException
        || isCategoryFailure(failure, CategoryFailure.Code.NOT_FOUND)) {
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
    if (isCategoryFailure(failure, CategoryFailure.Code.VERSION_STALE)
        || isOptimisticLockFailure(failure)) {
      return problem(412, "Pré-condição não atendida");
    }
    if (isCategoryFailure(failure, CategoryFailure.Code.NAME_ALREADY_EXISTS)) {
      return problem(409, "Conflito de categoria", "CATEGORY_NAME_ALREADY_EXISTS");
    }
    if (isCategoryFailure(failure, CategoryFailure.Code.HAS_DEPENDENCIES)) {
      return problem(409, "Categoria possui dependências", "CATEGORY_HAS_DEPENDENCIES");
    }
    if (failure instanceof InvalidCategoryException
        || isCategoryFailure(failure, CategoryFailure.Code.INVALID_JUSTIFICATION)) {
      return problem(422, "Alteração inválida");
    }
    if (failure instanceof CategoryFailure) return problem(400, "Requisição inválida");
    if (failure instanceof IllegalArgumentException) return problem(400, "Requisição inválida");
    return problem(500, "Falha nas categorias");
  }

  private boolean isCategoryFailure(Throwable failure, CategoryFailure.Code code) {
    return failure instanceof CategoryFailure categoryFailure && categoryFailure.code() == code;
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
    return problem(404, "Categoria ou campeonato não encontrado");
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
