package br.com.squadra.application.invitation.port;

import br.com.squadra.application.invitation.query.model.ChampionshipInvitationSummary;
import br.com.squadra.application.invitation.query.model.InvitationCursor;
import br.com.squadra.application.invitation.query.model.ReceivedInvitationSummary;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.domain.invitation.InvitationListStatus;
import io.smallrye.mutiny.Uni;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChampionshipInvitationRepository {

  Uni<Void> insert(ChampionshipInvitation invitation);

  Uni<Optional<ChampionshipInvitation>> findPendingForUpdate(
      UUID championshipId, UUID recipientUserId);

  Uni<Optional<ChampionshipInvitation>> findByRecipientForUpdate(
      UUID invitationId, UUID recipientUserId);

  Uni<Optional<ChampionshipInvitation>> findByChampionshipForUpdate(
      UUID championshipId, UUID invitationId);

  Uni<Void> update(ChampionshipInvitation invitation);

  Uni<List<ChampionshipInvitationSummary>> listForChampionship(
      UUID championshipId,
      Optional<InvitationListStatus> status,
      int fetchLimit,
      Optional<InvitationCursor> cursor,
      Instant now);

  Uni<List<ReceivedInvitationSummary>> listForRecipient(
      UUID recipientUserId,
      Optional<InvitationListStatus> status,
      int fetchLimit,
      Optional<InvitationCursor> cursor,
      Instant now);
}
