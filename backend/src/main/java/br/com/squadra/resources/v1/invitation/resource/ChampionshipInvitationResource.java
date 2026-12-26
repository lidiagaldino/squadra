package br.com.squadra.resources.v1.invitation.resource;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.invitation.InvalidInvitationCursorException;
import br.com.squadra.application.invitation.InvalidInvitationPageSizeException;
import br.com.squadra.application.invitation.InvalidInvitationStatusException;
import br.com.squadra.application.invitation.InvitationConflictException;
import br.com.squadra.application.invitation.InvitationNotFoundException;
import br.com.squadra.application.invitation.InvitationRecipientNotInvitableException;
import br.com.squadra.application.invitation.command.ChangeChampionshipInvitation;
import br.com.squadra.application.invitation.command.CreateChampionshipInvitation;
import br.com.squadra.application.invitation.query.ListChampionshipInvitations;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.invitation.mapper.InvitationRequestMapper;
import br.com.squadra.resources.v1.invitation.mapper.InvitationResponseMapper;
import br.com.squadra.resources.v1.invitation.request.CreateChampionshipInvitationRequest;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.UUID;

@Path("/api/v1/championships/{championshipId}/invitations")
@ApplicationScoped
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChampionshipInvitationResource {

  private final CreateChampionshipInvitation createInvitation;
  private final ListChampionshipInvitations listInvitations;
  private final ChangeChampionshipInvitation changeInvitation;
  private final SecurityIdentity securityIdentity;
  private final ObjectMapper objectMapper;

  @Inject
  public ChampionshipInvitationResource(
      CreateChampionshipInvitation createInvitation,
      ListChampionshipInvitations listInvitations,
      ChangeChampionshipInvitation changeInvitation,
      SecurityIdentity securityIdentity,
      ObjectMapper objectMapper) {
    this.createInvitation = createInvitation;
    this.listInvitations = listInvitations;
    this.changeInvitation = changeInvitation;
    this.securityIdentity = securityIdentity;
    this.objectMapper = objectMapper;
  }

  @POST
  public Uni<Response> create(
      @PathParam("championshipId") String championshipId, String requestBody) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    final UUID parsedChampionshipId;
    try {
      parsedChampionshipId = UUID.fromString(championshipId);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().item(notFound());
    }
    final CreateChampionshipInvitationRequest request;
    try {
      request =
          InvitationRequestMapper.createChampionshipInvitation(objectMapper.readTree(requestBody));
    } catch (IllegalArgumentException | JsonProcessingException exception) {
      return Uni.createFrom().item(invalidRequest());
    }
    return createInvitation
        .execute(parsedChampionshipId, request.recipientUserId())
        .map(invitation ->
            Response.status(Response.Status.CREATED)
                .header("Cache-Control", "no-store")
                .entity(InvitationResponseMapper.championshipInvitation(invitation))
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @GET
  public Uni<Response> list(
      @PathParam("championshipId") String championshipId,
      @QueryParam("status") String status,
      @QueryParam("limit") Integer limit,
      @QueryParam("cursor") String cursor) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    final UUID parsedChampionshipId;
    try {
      parsedChampionshipId = UUID.fromString(championshipId);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().item(notFound());
    }
    return listInvitations
        .execute(parsedChampionshipId, limit, cursor, status)
        .map(page ->
            Response.ok(InvitationResponseMapper.championshipInvitations(page))
                .header("Cache-Control", "no-store")
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @DELETE
  @Path("{invitationId}")
  public Uni<Response> cancel(
      @PathParam("championshipId") String championshipId,
      @PathParam("invitationId") String invitationId) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    final UUID parsedChampionshipId;
    final UUID parsedInvitationId;
    try {
      parsedChampionshipId = UUID.fromString(championshipId);
      parsedInvitationId = UUID.fromString(invitationId);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().item(notFound());
    }
    return changeInvitation
        .cancel(parsedChampionshipId, parsedInvitationId)
        .map(ignored -> Response.noContent().header("Cache-Control", "no-store").build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException
        || failure instanceof ChampionshipNotFoundException
        || failure instanceof InvitationNotFoundException) {
      return notFound();
    }
    if (failure instanceof InsufficientChampionshipPermissionException) {
      return problem(
          403,
          "Acesso negado",
          "Somente a proprietária do campeonato pode gerenciar convites.",
          "INSUFFICIENT_CHAMPIONSHIP_PERMISSION");
    }
    if (failure instanceof InvitationRecipientNotInvitableException) {
      return problem(
          422,
          "Destinatário não elegível",
          "Não foi possível criar um convite para o destinatário informado.",
          "RECIPIENT_NOT_INVITABLE");
    }
    if (failure instanceof InvitationConflictException) {
      return problem(
          409,
          "Conflito de convite",
          "O convite não pode ser alterado no estado atual.",
          "INVITATION_STATE_CONFLICT");
    }
    if (failure instanceof InvalidInvitationCursorException
        || failure instanceof InvalidInvitationPageSizeException
        || failure instanceof InvalidInvitationStatusException) {
      return problem(400, "Requisição inválida", "Verifique os filtros e a paginação informados.");
    }
    if (failure instanceof IllegalArgumentException) {
      return invalidRequest();
    }
    return problem(
        500, "Falha ao processar convite", "Não foi possível concluir a operação agora.");
  }

  private Response unauthenticated() {
    return problem(401, "Não autenticada", "Autentique-se para continuar.");
  }

  private Response invalidRequest() {
    return problem(400, "Dados inválidos", "Revise os dados do convite informados.");
  }

  private Response notFound() {
    return problem(404, "Convite não encontrado", "O convite ou campeonato não está disponível.");
  }

  private Response problem(int status, String title, String detail) {
    return problem(status, title, detail, null);
  }

  private Response problem(int status, String title, String detail, String code) {
    var entity =
        code == null
            ? ProblemDetails.of(status, title, detail)
            : ProblemDetails.of(status, title, detail, code);
    return Response.status(status)
        .type("application/problem+json")
        .header("Cache-Control", "no-store")
        .entity(entity)
        .build();
  }
}
