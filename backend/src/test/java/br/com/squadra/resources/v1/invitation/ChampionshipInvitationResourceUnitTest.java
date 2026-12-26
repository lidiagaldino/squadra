package br.com.squadra.resources.v1.invitation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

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
import br.com.squadra.application.invitation.query.model.ChampionshipInvitationSummary;
import br.com.squadra.application.invitation.query.model.InvitationPage;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.domain.invitation.InvitationListStatus;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.invitation.resource.ChampionshipInvitationResource;
import br.com.squadra.resources.v1.invitation.response.ChampionshipInvitationListResponse;
import br.com.squadra.resources.v1.invitation.response.ChampionshipInvitationResponse;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChampionshipInvitationResourceUnitTest {

  private static final UUID CHAMPIONSHIP_ID = UUID.randomUUID();
  private static final UUID INVITATION_ID = UUID.randomUUID();
  private static final UUID RECIPIENT_ID = UUID.randomUUID();
  private static final Instant NOW = Instant.parse("2026-12-17T12:00:00Z");

  private final CreateChampionshipInvitation create = mock(CreateChampionshipInvitation.class);
  private final ListChampionshipInvitations list = mock(ListChampionshipInvitations.class);
  private final ChangeChampionshipInvitation change = mock(ChangeChampionshipInvitation.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipInvitationResource resource =
      new ChampionshipInvitationResource(
          create, list, change, identity, new com.fasterxml.jackson.databind.ObjectMapper());

  @Test
  void handlesAuthenticationMalformedPathsAndInvalidBodies() {
    when(identity.isAnonymous()).thenReturn(true);
    assertProblem(resource.create(CHAMPIONSHIP_ID.toString(), "{").await().indefinitely(), 401);
    assertProblem(resource.list("bad", null, null, null).await().indefinitely(), 401);
    assertProblem(resource.cancel("bad", "bad").await().indefinitely(), 401);

    when(identity.isAnonymous()).thenReturn(false);
    assertProblem(resource.create("bad", "{}").await().indefinitely(), 404);
    assertProblem(resource.create(CHAMPIONSHIP_ID.toString(), "{").await().indefinitely(), 400);
    assertProblem(resource.create(CHAMPIONSHIP_ID.toString(), "{}").await().indefinitely(), 400);
    assertProblem(resource.list("bad", null, null, null).await().indefinitely(), 404);
    assertProblem(resource.cancel("bad", INVITATION_ID.toString()).await().indefinitely(), 404);
    assertProblem(resource.cancel(CHAMPIONSHIP_ID.toString(), "bad").await().indefinitely(), 404);
  }

  @Test
  void createsInvitationAndMapsBusinessAndInfrastructureFailuresToProblemDetails() {
    when(identity.isAnonymous()).thenReturn(false);
    when(create.execute(any(), any())).thenReturn(Uni.createFrom().item(invitation()));

    Response created =
        resource
            .create(CHAMPIONSHIP_ID.toString(), "{\"recipientUserId\":\"" + RECIPIENT_ID + "\"}")
            .await()
            .indefinitely();
    assertEquals(201, created.getStatus());
    assertEquals("no-store", created.getHeaderString("Cache-Control"));
    assertInstanceOf(ChampionshipInvitationResponse.class, created.getEntity());

    for (Throwable failure :
        List.of(
            new LocalIdentityNotProvisionedException(),
            new ChampionshipNotFoundException(),
            new InvitationNotFoundException())) {
      when(create.execute(any(), any())).thenReturn(Uni.createFrom().failure(failure));
      assertProblem(createRequest(), 404);
    }
    when(create.execute(any(), any()))
        .thenReturn(Uni.createFrom().failure(new InsufficientChampionshipPermissionException()));
    assertProblem(createRequest(), 403);
    when(create.execute(any(), any()))
        .thenReturn(Uni.createFrom().failure(new InvitationRecipientNotInvitableException()));
    assertProblem(createRequest(), 422);
    when(create.execute(any(), any()))
        .thenReturn(Uni.createFrom().failure(new InvitationConflictException()));
    assertProblem(createRequest(), 409);
    when(create.execute(any(), any()))
        .thenReturn(Uni.createFrom().failure(new IllegalArgumentException("private detail")));
    assertProblem(createRequest(), 400);
    when(create.execute(any(), any()))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("database secret")));
    Response failed = createRequest();
    assertProblem(failed, 500);
    assertEquals(
        "Não foi possível concluir a operação agora.",
        ((ProblemDetails) failed.getEntity()).detail());
  }

  @Test
  void listsAndCancelsWithOwnerScopedErrorMapping() {
    when(identity.isAnonymous()).thenReturn(false);
    when(list.execute(any(), any(), any(), any()))
        .thenReturn(Uni.createFrom().item(new InvitationPage<>(List.of(summary()), null)));
    Response listed =
        resource.list(CHAMPIONSHIP_ID.toString(), null, null, null).await().indefinitely();
    assertEquals(200, listed.getStatus());
    assertInstanceOf(ChampionshipInvitationListResponse.class, listed.getEntity());

    for (Throwable failure :
        List.of(
            new LocalIdentityNotProvisionedException(),
            new ChampionshipNotFoundException(),
            new InvitationNotFoundException())) {
      when(list.execute(any(), any(), any(), any())).thenReturn(Uni.createFrom().failure(failure));
      assertProblem(
          resource.list(CHAMPIONSHIP_ID.toString(), null, null, null).await().indefinitely(), 404);
    }
    when(list.execute(any(), any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new InsufficientChampionshipPermissionException()));
    assertProblem(
        resource.list(CHAMPIONSHIP_ID.toString(), null, null, null).await().indefinitely(), 403);
    when(list.execute(any(), any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new InvalidInvitationCursorException()));
    assertProblem(
        resource.list(CHAMPIONSHIP_ID.toString(), null, null, null).await().indefinitely(), 400);
    when(list.execute(any(), any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new InvalidInvitationPageSizeException()));
    assertProblem(
        resource.list(CHAMPIONSHIP_ID.toString(), null, null, null).await().indefinitely(), 400);
    when(list.execute(any(), any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new InvalidInvitationStatusException()));
    assertProblem(
        resource.list(CHAMPIONSHIP_ID.toString(), null, null, null).await().indefinitely(), 400);

    when(change.cancel(CHAMPIONSHIP_ID, INVITATION_ID))
        .thenReturn(Uni.createFrom().item(invitation()));
    Response cancelled =
        resource
            .cancel(CHAMPIONSHIP_ID.toString(), INVITATION_ID.toString())
            .await()
            .indefinitely();
    assertEquals(204, cancelled.getStatus());
    when(change.cancel(CHAMPIONSHIP_ID, INVITATION_ID))
        .thenReturn(Uni.createFrom().failure(new InvitationConflictException()));
    assertProblem(
        resource
            .cancel(CHAMPIONSHIP_ID.toString(), INVITATION_ID.toString())
            .await()
            .indefinitely(),
        409);
  }

  private Response createRequest() {
    return resource
        .create(CHAMPIONSHIP_ID.toString(), "{\"recipientUserId\":\"" + RECIPIENT_ID + "\"}")
        .await()
        .indefinitely();
  }

  private static ChampionshipInvitation invitation() {
    return ChampionshipInvitation.create(
        INVITATION_ID, CHAMPIONSHIP_ID, UUID.randomUUID(), RECIPIENT_ID, NOW);
  }

  private static ChampionshipInvitationSummary summary() {
    return new ChampionshipInvitationSummary(
        INVITATION_ID,
        CHAMPIONSHIP_ID,
        "Cup",
        RECIPIENT_ID,
        InvitationListStatus.PENDING,
        NOW,
        NOW.plusSeconds(1));
  }

  private static void assertProblem(Response response, int status) {
    assertEquals(status, response.getStatus());
    assertEquals("application/problem+json", response.getMediaType().toString());
    assertInstanceOf(ProblemDetails.class, response.getEntity());
  }
}
