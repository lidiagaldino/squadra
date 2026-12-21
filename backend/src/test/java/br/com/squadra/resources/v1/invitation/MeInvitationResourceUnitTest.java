package br.com.squadra.resources.v1.invitation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.invitation.InvalidInvitationCursorException;
import br.com.squadra.application.invitation.InvalidInvitationPageSizeException;
import br.com.squadra.application.invitation.InvalidInvitationStatusException;
import br.com.squadra.application.invitation.InvitationConflictException;
import br.com.squadra.application.invitation.InvitationNotFoundException;
import br.com.squadra.application.invitation.command.ChangeChampionshipInvitation;
import br.com.squadra.application.invitation.query.ListMyInvitations;
import br.com.squadra.application.invitation.query.model.InvitationPage;
import br.com.squadra.application.invitation.query.model.ReceivedInvitationSummary;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.domain.invitation.InvitationListStatus;
import br.com.squadra.resources.v1.ProblemDetails;
import br.com.squadra.resources.v1.invitation.resource.MeInvitationResource;
import br.com.squadra.resources.v1.invitation.response.InvitationActionResponse;
import br.com.squadra.resources.v1.invitation.response.ReceivedInvitationListResponse;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class MeInvitationResourceUnitTest {

  private static final UUID INVITATION_ID = UUID.randomUUID();
  private static final UUID CHAMPIONSHIP_ID = UUID.randomUUID();
  private static final Instant NOW = Instant.parse("2026-12-17T12:00:00Z");

  private final ListMyInvitations list = mock(ListMyInvitations.class);
  private final ChangeChampionshipInvitation change = mock(ChangeChampionshipInvitation.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final MeInvitationResource resource = new MeInvitationResource(list, change, identity);

  @Test
  void protectsListingAndInvitationActionsAndMapsSuccessResponses() {
    when(identity.isAnonymous()).thenReturn(true);
    assertProblem(resource.list(null, null, null).await().indefinitely(), 401);
    assertProblem(resource.accept("bad").await().indefinitely(), 401);
    assertProblem(resource.decline("bad").await().indefinitely(), 401);

    when(identity.isAnonymous()).thenReturn(false);
    when(list.execute(any(), any(), any()))
        .thenReturn(Uni.createFrom().item(new InvitationPage<>(List.of(summary()), null)));
    Response listed = resource.list(null, null, null).await().indefinitely();
    assertEquals(200, listed.getStatus());
    assertInstanceOf(ReceivedInvitationListResponse.class, listed.getEntity());

    when(change.accept(INVITATION_ID)).thenReturn(Uni.createFrom().item(invitation()));
    Response accepted = resource.accept(INVITATION_ID.toString()).await().indefinitely();
    assertEquals(200, accepted.getStatus());
    assertInstanceOf(InvitationActionResponse.class, accepted.getEntity());
    when(change.decline(INVITATION_ID)).thenReturn(Uni.createFrom().item(invitation()));
    assertEquals(
        204, resource.decline(INVITATION_ID.toString()).await().indefinitely().getStatus());
    assertProblem(resource.accept("bad").await().indefinitely(), 404);
  }

  @Test
  void mapsRecipientScopedNotFoundConflictInvalidQueryAndUnexpectedFailures() {
    when(identity.isAnonymous()).thenReturn(false);
    when(list.execute(any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new LocalIdentityNotProvisionedException()));
    assertProblem(resource.list(null, null, null).await().indefinitely(), 404);
    when(list.execute(any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new InvalidInvitationCursorException()));
    assertProblem(resource.list(null, null, null).await().indefinitely(), 400);
    when(list.execute(any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new InvalidInvitationPageSizeException()));
    assertProblem(resource.list(null, null, null).await().indefinitely(), 400);
    when(list.execute(any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new InvalidInvitationStatusException()));
    assertProblem(resource.list(null, null, null).await().indefinitely(), 400);
    when(list.execute(any(), any(), any()))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("database detail")));
    Response listFailed = resource.list(null, null, null).await().indefinitely();
    assertProblem(listFailed, 500);
    assertEquals(
        "Não foi possível concluir a operação agora.",
        ((ProblemDetails) listFailed.getEntity()).detail());

    when(change.accept(INVITATION_ID))
        .thenReturn(Uni.createFrom().failure(new LocalIdentityNotProvisionedException()));
    assertProblem(resource.accept(INVITATION_ID.toString()).await().indefinitely(), 404);
    when(change.accept(INVITATION_ID))
        .thenReturn(Uni.createFrom().failure(new InvitationNotFoundException()));
    assertProblem(resource.accept(INVITATION_ID.toString()).await().indefinitely(), 404);
    when(change.accept(INVITATION_ID))
        .thenReturn(Uni.createFrom().failure(new InvitationConflictException()));
    assertProblem(resource.accept(INVITATION_ID.toString()).await().indefinitely(), 409);
    when(change.decline(INVITATION_ID))
        .thenReturn(Uni.createFrom().failure(new InvitationConflictException()));
    assertProblem(resource.decline(INVITATION_ID.toString()).await().indefinitely(), 409);
    when(change.accept(INVITATION_ID))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("sensitive")));
    assertProblem(resource.accept(INVITATION_ID.toString()).await().indefinitely(), 500);
  }

  private static ChampionshipInvitation invitation() {
    return ChampionshipInvitation.create(
        INVITATION_ID, CHAMPIONSHIP_ID, UUID.randomUUID(), UUID.randomUUID(), NOW);
  }

  private static ReceivedInvitationSummary summary() {
    return new ReceivedInvitationSummary(
        INVITATION_ID,
        CHAMPIONSHIP_ID,
        "Cup",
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
