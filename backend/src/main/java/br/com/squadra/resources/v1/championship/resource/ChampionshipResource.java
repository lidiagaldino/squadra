package br.com.squadra.resources.v1.championship.resource;

import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.command.CreateChampionship;
import br.com.squadra.application.championship.command.CreateChampionship.CreateChampionshipCommand;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.championship.request.CreateChampionshipRequest;
import br.com.squadra.resources.v1.championship.request.InvalidChampionshipRequestException;
import br.com.squadra.resources.v1.championship.response.ChampionshipResponse;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.net.URI;

@Path("/api/v1/championships")
@ApplicationScoped
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipResource {

  private final CreateChampionship createChampionship;
  private final SecurityIdentity securityIdentity;
  private final ObjectMapper objectMapper;

  @Inject
  public ChampionshipResource(
      CreateChampionship createChampionship,
      SecurityIdentity securityIdentity,
      ObjectMapper objectMapper) {
    this.createChampionship = createChampionship;
    this.securityIdentity = securityIdentity;
    this.objectMapper = objectMapper;
  }

  @POST
  public Uni<Response> create(String requestBody) {
    if (securityIdentity.isAnonymous()) {
      return Uni.createFrom()
          .item(problem(401, "Não autenticada", "Autentique-se para continuar."));
    }
    final CreateChampionshipRequest request;
    try {
      request = objectMapper.readValue(requestBody, CreateChampionshipRequest.class);
    } catch (JsonProcessingException | IllegalArgumentException exception) {
      return Uni.createFrom()
          .item(problem(400, "Requisição inválida", "Revise os dados enviados."));
    }
    return createRequest(request);
  }

  Uni<Response> createRequest(CreateChampionshipRequest request) {
    if (securityIdentity.isAnonymous()) {
      return Uni.createFrom()
          .item(problem(401, "Não autenticada", "Autentique-se para continuar."));
    }
    if (request == null) {
      return Uni.createFrom()
          .item(problem(400, "Requisição inválida", "Informe os dados do campeonato."));
    }
    if (request.containsUnsupportedFields()) {
      return Uni.createFrom()
          .item(problem(400, "Requisição inválida", "A requisição contém campos não permitidos."));
    }
    if (request.hasExplicitNullTimeZone()) {
      return Uni.createFrom()
          .item(problem(400, "Dados inválidos", "Informe um fuso horário válido."));
    }

    final CreateChampionshipCommand command;
    try {
      command =
          new CreateChampionshipCommand(
              request.name,
              request.description,
              request.parsedStartDate(),
              request.parsedEndDate(),
              request.location,
              request.timeZone);
    } catch (InvalidChampionshipRequestException exception) {
      return Uni.createFrom().item(problem(400, "Dados inválidos", exception.getMessage()));
    }

    return createChampionship
        .execute(command)
        .map(championship ->
            Response.created(URI.create("/api/v1/championships/" + championship.id()))
                .header("Cache-Control", "no-store")
                .entity(ChampionshipResponse.from(championship))
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException) {
      return problem(
          404,
          "Identidade local não encontrada",
          "Provisione sua identidade antes de criar um campeonato.");
    }
    if (failure instanceof IllegalArgumentException) {
      return problem(400, "Dados inválidos", "Revise os campos informados e tente novamente.");
    }
    return problem(500, "Falha ao criar campeonato", "Não foi possível criar o campeonato agora.");
  }

  private Response problem(int status, String title, String detail) {
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(ProblemDetails.of(status, title, detail))
        .build();
  }
}
