package br.com.squadra.resources.v1;

import br.com.squadra.application.championship.ChampionshipDetails;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.ChampionshipPatch;
import br.com.squadra.application.championship.ChampionshipVersionConflictException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.UpdateChampionship;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.OptimisticLockException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.hibernate.StaleStateException;

@Path("/api/v1/championships/{id}")
@ApplicationScoped
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipUpdateResource {

  private static final Pattern ETAG_VERSION = Pattern.compile("\\\"(0|[1-9][0-9]*)\\\"");

  private final UpdateChampionship updateChampionship;
  private final SecurityIdentity securityIdentity;
  private final ObjectMapper objectMapper;

  @Inject
  public ChampionshipUpdateResource(
      UpdateChampionship updateChampionship,
      SecurityIdentity securityIdentity,
      ObjectMapper objectMapper) {
    this.updateChampionship = updateChampionship;
    this.securityIdentity = securityIdentity;
    this.objectMapper = objectMapper;
  }

  @PATCH
  @Consumes("application/merge-patch+json")
  public Uni<Response> patch(
      @PathParam("id") String id, @HeaderParam("If-Match") String ifMatch, String requestBody) {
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
    final long expectedVersion;
    try {
      expectedVersion = parseVersion(ifMatch);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom()
          .item(problem(400, "Pré-condição inválida", "Informe um cabeçalho If-Match válido."));
    }

    final ChampionshipPatch patch;
    if (requestBody == null) {
      return Uni.createFrom().item(problem(400, "Dados inválidos", "Revise os campos enviados."));
    }
    try {
      patch = ChampionshipPatchRequest.parse(objectMapper.readTree(requestBody));
    } catch (JsonProcessingException
        | InvalidChampionshipRequestException
        | IllegalArgumentException exception) {
      return Uni.createFrom().item(problem(400, "Dados inválidos", "Revise os campos enviados."));
    }

    return updateChampionship
        .execute(championshipId, expectedVersion, patch)
        .map(this::updatedResponse)
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  static long parseVersion(String ifMatch) {
    if (ifMatch == null) throw new IllegalArgumentException("If-Match is required");
    Matcher matcher = ETAG_VERSION.matcher(ifMatch);
    if (!matcher.matches())
      throw new IllegalArgumentException("If-Match must contain one version tag");
    try {
      return Long.parseLong(matcher.group(1));
    } catch (NumberFormatException exception) {
      throw new IllegalArgumentException("If-Match version is out of range", exception);
    }
  }

  private Response updatedResponse(ChampionshipDetails details) {
    ChampionshipDetailsResponse response = ChampionshipDetailsResponse.from(details);
    return Response.ok(response)
        .header("ETag", ChampionshipDetailsResource.quoteVersion(response.version()))
        .header("Cache-Control", "no-store")
        .build();
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException
        || failure instanceof ChampionshipNotFoundException) {
      return notFound();
    }
    if (failure instanceof InsufficientChampionshipPermissionException) {
      return problem(403, "Acesso negado", "Você não tem permissão para editar este campeonato.");
    }
    if (isOptimisticLockFailure(failure)) {
      return problem(
          409,
          "Conflito de versão",
          "O campeonato foi alterado desde a última consulta. Recarregue antes de editar.");
    }
    if (failure instanceof IllegalArgumentException) {
      return problem(400, "Dados inválidos", "Revise os campos enviados.");
    }
    return problem(
        500, "Falha ao atualizar campeonato", "Não foi possível salvar as alterações agora.");
  }

  private boolean isOptimisticLockFailure(Throwable failure) {
    Throwable current = failure;
    while (current != null) {
      if (current instanceof ChampionshipVersionConflictException
          || current instanceof OptimisticLockException
          || current instanceof StaleStateException) {
        return true;
      }
      current = current.getCause();
    }
    return false;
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
