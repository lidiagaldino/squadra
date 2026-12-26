package br.com.squadra.application.invitation.command;

import br.com.squadra.application.access.port.AccessAuditEventRepository;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.invitation.InvitationRecipientNotInvitableException;
import br.com.squadra.application.invitation.port.ChampionshipInvitationRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class CreateChampionshipInvitation {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipInvitationRepository invitations;
  private final AccessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public CreateChampionshipInvitation(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members,
      ChampionshipInvitationRepository invitations,
      AccessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.identities = identities;
    this.users = users;
    this.members = members;
    this.invitations = invitations;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<ChampionshipInvitation> execute(UUID championshipId, UUID recipientUserId) {
    if (championshipId == null || recipientUserId == null) {
      return Uni.createFrom()
          .failure(new IllegalArgumentException("invitation fields are required"));
    }
    var identity = identities.currentIdentity();
    return unitOfWork.withTransaction(() ->
        users
            .findByIssuerAndSubject(identity.issuer(), identity.subject())
            .flatMap(optionalActor -> {
              var actor = optionalActor.orElseThrow(LocalIdentityNotProvisionedException::new);
              return members
                  .findByChampionshipAndUserForUpdate(championshipId, actor.id())
                  .flatMap(optionalMembership -> {
                    var membership =
                        optionalMembership.orElseThrow(ChampionshipNotFoundException::new);
                    if (membership.role() != MembershipRole.OWNER) {
                      return Uni.createFrom()
                          .failure(new InsufficientChampionshipPermissionException());
                    }
                    if (actor.id().equals(recipientUserId)) {
                      return Uni.createFrom()
                          .failure(new InvitationRecipientNotInvitableException());
                    }
                    return users
                        .findById(recipientUserId)
                        .flatMap(optionalRecipient -> {
                          if (optionalRecipient.isEmpty()) {
                            return Uni.createFrom()
                                .failure(new InvitationRecipientNotInvitableException());
                          }
                          return invitations
                              .findPendingForUpdate(championshipId, recipientUserId)
                              .flatMap(pending ->
                                  members
                                      .findByChampionshipAndUser(championshipId, recipientUserId)
                                      .flatMap(existingMembership -> {
                                        if (existingMembership.isPresent()) {
                                          return Uni.createFrom()
                                              .failure(
                                                  new InvitationRecipientNotInvitableException());
                                        }
                                        return issueInvitation(
                                            championshipId, actor.id(), recipientUserId, pending);
                                      }));
                        });
                  });
            }));
  }

  private Uni<ChampionshipInvitation> issueInvitation(
      UUID championshipId,
      UUID actorUserId,
      UUID recipientUserId,
      Optional<ChampionshipInvitation> pending) {
    var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
    Uni<Void> replacement = Uni.createFrom().voidItem();
    if (pending.isPresent()) {
      var previous = pending.get().replace(now);
      replacement =
          invitations
              .update(previous)
              .chain(() ->
                  audit.append(
                      InvitationAuditEvents.lifecycle(
                          championshipId,
                          actorUserId,
                          previous.id(),
                          AccessAuditAction.INVITATION_REPLACED,
                          now)));
    }
    var invitation =
        ChampionshipInvitation.create(
            UUID.randomUUID(), championshipId, actorUserId, recipientUserId, now);
    return replacement
        .chain(() -> invitations.insert(invitation))
        .chain(() ->
            audit.append(
                InvitationAuditEvents.lifecycle(
                    championshipId,
                    actorUserId,
                    invitation.id(),
                    AccessAuditAction.INVITATION_CREATED,
                    now)))
        .replaceWith(invitation);
  }
}
