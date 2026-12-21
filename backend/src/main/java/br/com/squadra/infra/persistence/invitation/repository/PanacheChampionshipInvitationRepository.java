package br.com.squadra.infra.persistence.invitation.repository;

import br.com.squadra.application.invitation.InvitationConflictException;
import br.com.squadra.application.invitation.InvitationNotFoundException;
import br.com.squadra.application.invitation.InvitationRecipientNotInvitableException;
import br.com.squadra.application.invitation.port.ChampionshipInvitationRepository;
import br.com.squadra.application.invitation.query.model.ChampionshipInvitationSummary;
import br.com.squadra.application.invitation.query.model.InvitationCursor;
import br.com.squadra.application.invitation.query.model.ReceivedInvitationSummary;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.domain.invitation.InvitationListStatus;
import br.com.squadra.infra.persistence.invitation.entity.ChampionshipInvitationEntity;
import br.com.squadra.infra.persistence.invitation.mapper.ChampionshipInvitationEntityMapper;
import br.com.squadra.infra.persistence.invitation.projection.ChampionshipInvitationSummaryProjection;
import br.com.squadra.infra.persistence.invitation.projection.ReceivedInvitationSummaryProjection;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class PanacheChampionshipInvitationRepository implements ChampionshipInvitationRepository {

  private static final String PENDING_RECIPIENT_CONSTRAINT =
      "uq_championship_invitations_pending_recipient";
  private static final String EXISTING_MEMBER_CONSTRAINT =
      "ck_championship_invitations_recipient_not_member";

  private final ChampionshipInvitationEntityRepository entities;

  @Inject
  public PanacheChampionshipInvitationRepository(ChampionshipInvitationEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<Void> insert(ChampionshipInvitation invitation) {
    return entities
        .persistAndFlush(ChampionshipInvitationEntityMapper.toEntity(invitation))
        .replaceWithVoid()
        .onFailure()
        .transform(this::mapConstraintViolation);
  }

  @Override
  public Uni<Optional<ChampionshipInvitation>> findPendingForUpdate(
      UUID championshipId, UUID recipientUserId) {
    return lock(
        "from ChampionshipInvitationEntity i where i.championshipId = :championshipId "
            + "and i.recipientUserId = :recipientUserId and i.status = 'PENDING'",
        query ->
            query
                .setParameter("championshipId", championshipId)
                .setParameter("recipientUserId", recipientUserId));
  }

  @Override
  public Uni<Optional<ChampionshipInvitation>> findByRecipientForUpdate(
      UUID invitationId, UUID recipientUserId) {
    return lock(
        "from ChampionshipInvitationEntity i where i.id = :invitationId "
            + "and i.recipientUserId = :recipientUserId",
        query ->
            query
                .setParameter("invitationId", invitationId)
                .setParameter("recipientUserId", recipientUserId));
  }

  @Override
  public Uni<Optional<ChampionshipInvitation>> findByChampionshipForUpdate(
      UUID championshipId, UUID invitationId) {
    return lock(
        "from ChampionshipInvitationEntity i where i.championshipId = :championshipId "
            + "and i.id = :invitationId",
        query ->
            query
                .setParameter("championshipId", championshipId)
                .setParameter("invitationId", invitationId));
  }

  @Override
  public Uni<Void> update(ChampionshipInvitation invitation) {
    return entities
        .findById(invitation.id())
        .flatMap(entity -> {
          if (entity == null) {
            return Uni.createFrom().failure(new InvitationNotFoundException());
          }
          entity.status = invitation.status().name();
          entity.acceptedAt = invitation.acceptedAt();
          entity.declinedAt = invitation.declinedAt();
          entity.revokedAt = invitation.revokedAt();
          entity.replacedAt = invitation.replacedAt();
          return entities.flush().replaceWithVoid();
        })
        .onFailure()
        .transform(this::mapConstraintViolation);
  }

  @Override
  public Uni<List<ChampionshipInvitationSummary>> listForChampionship(
      UUID championshipId,
      Optional<InvitationListStatus> status,
      int fetchLimit,
      Optional<InvitationCursor> cursor,
      Instant now) {
    String query =
        "select new br.com.squadra.infra.persistence.invitation.projection."
            + "ChampionshipInvitationSummaryProjection(i.id, i.championshipId, c.name, "
            + "i.recipientUserId, case when i.status = 'PENDING' and i.expiresAt <= :now "
            + "then 'EXPIRED' else i.status end, i.createdAt, i.expiresAt) "
            + "from ChampionshipInvitationEntity i join ChampionshipEntity c "
            + "on c.id = i.championshipId where i.championshipId = :championshipId";
    query += statusPredicate(status);
    if (cursor.isPresent()) {
      query += " and (i.createdAt < :createdAt or (i.createdAt = :createdAt and i.id < :id))";
    }
    query += " order by i.createdAt desc, i.id desc";
    String hql = query;
    return Panache.getSession()
        .chain(session -> {
          var selection =
              session
                  .createQuery(hql, ChampionshipInvitationSummaryProjection.class)
                  .setParameter("now", now)
                  .setParameter("championshipId", championshipId)
                  .setMaxResults(fetchLimit);
          status
              .filter(PanacheChampionshipInvitationRepository::isTerminalStatus)
              .ifPresent(value -> selection.setParameter("status", value.name()));
          cursor.ifPresent(value -> {
            selection.setParameter("createdAt", value.createdAt());
            selection.setParameter("id", value.id());
          });
          return selection.getResultList();
        })
        .map(
            rows -> rows.stream().map(ChampionshipInvitationSummaryProjection::toSummary).toList());
  }

  @Override
  public Uni<List<ReceivedInvitationSummary>> listForRecipient(
      UUID recipientUserId,
      Optional<InvitationListStatus> status,
      int fetchLimit,
      Optional<InvitationCursor> cursor,
      Instant now) {
    String query =
        "select new br.com.squadra.infra.persistence.invitation.projection."
            + "ReceivedInvitationSummaryProjection(i.id, i.championshipId, c.name, "
            + "case when i.status = 'PENDING' and i.expiresAt <= :now "
            + "then 'EXPIRED' else i.status end, i.createdAt, i.expiresAt) "
            + "from ChampionshipInvitationEntity i join ChampionshipEntity c "
            + "on c.id = i.championshipId where i.recipientUserId = :recipientUserId";
    query += statusPredicate(status);
    if (cursor.isPresent()) {
      query += " and (i.createdAt < :createdAt or (i.createdAt = :createdAt and i.id < :id))";
    }
    query += " order by i.createdAt desc, i.id desc";
    String hql = query;
    return Panache.getSession()
        .chain(session -> {
          var selection =
              session
                  .createQuery(hql, ReceivedInvitationSummaryProjection.class)
                  .setParameter("now", now)
                  .setParameter("recipientUserId", recipientUserId)
                  .setMaxResults(fetchLimit);
          status
              .filter(PanacheChampionshipInvitationRepository::isTerminalStatus)
              .ifPresent(value -> selection.setParameter("status", value.name()));
          cursor.ifPresent(value -> {
            selection.setParameter("createdAt", value.createdAt());
            selection.setParameter("id", value.id());
          });
          return selection.getResultList();
        })
        .map(rows -> rows.stream().map(ReceivedInvitationSummaryProjection::toSummary).toList());
  }

  private Uni<Optional<ChampionshipInvitation>> lock(
      String hql,
      java.util.function.Function<
              org.hibernate.reactive.mutiny.Mutiny.SelectionQuery<ChampionshipInvitationEntity>,
              org.hibernate.reactive.mutiny.Mutiny.SelectionQuery<ChampionshipInvitationEntity>>
          parameters) {
    return Panache.getSession()
        .chain(session -> {
          var query = session.createQuery(hql, ChampionshipInvitationEntity.class);
          parameters.apply(query);
          return query.setLockMode(LockModeType.PESSIMISTIC_WRITE).getSingleResultOrNull();
        })
        .map(entity ->
            Optional.ofNullable(entity).map(ChampionshipInvitationEntityMapper::toDomain));
  }

  private Throwable mapConstraintViolation(Throwable failure) {
    String constraint = InvitationConstraintViolation.constraintName(failure);
    if (PENDING_RECIPIENT_CONSTRAINT.equals(constraint)) {
      return new InvitationConflictException();
    }
    if (EXISTING_MEMBER_CONSTRAINT.equals(constraint)) {
      return new InvitationRecipientNotInvitableException();
    }
    return failure;
  }

  private static String statusPredicate(Optional<InvitationListStatus> status) {
    if (status.isEmpty()) return "";
    return switch (status.get()) {
      case PENDING -> " and i.status = 'PENDING' and i.expiresAt > :now";
      case EXPIRED -> " and i.status = 'PENDING' and i.expiresAt <= :now";
      case ACCEPTED, DECLINED, REVOKED, REPLACED -> " and i.status = :status";
    };
  }

  private static boolean isTerminalStatus(InvitationListStatus status) {
    return status == InvitationListStatus.ACCEPTED
        || status == InvitationListStatus.DECLINED
        || status == InvitationListStatus.REVOKED
        || status == InvitationListStatus.REPLACED;
  }
}
