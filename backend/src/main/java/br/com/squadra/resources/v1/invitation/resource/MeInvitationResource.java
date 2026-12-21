package br.com.squadra.resources.v1.invitation.resource;

import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.invitation.InvalidInvitationCursorException;
import br.com.squadra.application.invitation.InvalidInvitationPageSizeException;
import br.com.squadra.application.invitation.InvalidInvitationStatusException;
import br.com.squadra.application.invitation.InvitationConflictException;
import br.com.squadra.application.invitation.InvitationNotFoundException;
import br.com.squadra.application.invitation.command.ChangeChampionshipInvitation;
import br.com.squadra.application.invitation.query.ListMyInvitations;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.invitation.mapper.InvitationResponseMapper;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.UUID;

@Path("/api/v1/me/invitations")
@ApplicationScoped
@Produces(MediaType.APPLICATION_JSON)
public class MeInvitationResource {

  private final ListMyInvitations listInvitations;
  private final ChangeChampionshipInvitation changeInvitation;
  private final SecurityIdentity securityIdentity;

  @Inject
  public MeInvitationResource(
      ListMyInvitations listInvitations,
      ChangeChampionshipInvitation changeInvitation,
      SecurityIdentity securityIdentity) {
    this.listInvitations = listInvitations;
    this.changeInvitation = changeInvitation;
    this.securityIdentity = securityIdentity;
  }

  @GET
  public Uni<Response> list(
      @QueryParam("status") String status,
      @QueryParam("limit") Integer limit,
      @QueryParam("cursor") String cursor) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    return listInvitations
        .execute(limit, cursor, status)
        .map(page ->
            Response.ok(InvitationResponseMapper.receivedInvitations(page))
                .header("Cache-Control", "no-store")
                .build())
        .onFailure()
        .recoverWithItem(this::mapFailure);
  }

  @POST
  @Path("{invitationId}/accept")
  public Uni<Response> accept(@PathParam("invitationId") String invitationId) {
    return transition(invitationId, true);
  }

  @POST
  @Path("{invitationId}/decline")
  public Uni<Response> decline(@PathParam("invitationId") String invitationId) {
    return transition(invitationId, false);
  }

  private Uni<Response> transition(String invitationId, boolean accept) {
    if (securityIdentity.isAnonymous()) return Uni.createFrom().item(unauthenticated());
    final UUID parsedInvitationId;
    try {
      parsedInvitationId = UUID.fromString(invitationId);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().item(notFound());
    }
    Uni<Response> result =
        accept
            ? changeInvitation
                .accept(parsedInvitationId)
                .map(invitation ->
                    Response.ok(InvitationResponseMapper.invitationAction(invitation))
                        .header("Cache-Control", "no-store")
                        .build())
            : changeInvitation
                .decline(parsedInvitationId)
                .map(ignored -> Response.noContent().header("Cache-Control", "no-store").build());
    return result.onFailure().recoverWithItem(this::mapFailure);
  }

  private Response mapFailure(Throwable failure) {
    if (failure instanceof LocalIdentityNotProvisionedException
        || failure instanceof InvitationNotFoundException) {
      return notFound();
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
    return problem(
        500, "Falha ao processar convite", "Não foi possível concluir a operação agora.");
  }

  private Response unauthenticated() {
    return problem(401, "Não autenticada", "Autentique-se para continuar.");
  }

  private Response notFound() {
    return problem(404, "Convite não encontrado", "O convite não está disponível.");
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
