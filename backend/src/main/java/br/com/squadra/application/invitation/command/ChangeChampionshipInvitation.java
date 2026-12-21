package br.com.squadra.application.invitation.command;

import br.com.squadra.application.access.port.AccessAuditEventRepository;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.invitation.InvitationConflictException;
import br.com.squadra.application.invitation.InvitationNotFoundException;
import br.com.squadra.application.invitation.port.ChampionshipInvitationRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.domain.invitation.InvalidInvitationTransitionException;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@ApplicationScoped
public class ChangeChampionshipInvitation {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipInvitationRepository invitations;
  private final AccessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ChangeChampionshipInvitation(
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

  public Uni<ChampionshipInvitation> accept(UUID invitationId) {
    return transitionForRecipient(invitationId, AccessAuditAction.INVITATION_ACCEPTED);
  }

  public Uni<ChampionshipInvitation> decline(UUID invitationId) {
    return transitionForRecipient(invitationId, AccessAuditAction.INVITATION_DECLINED);
  }

  public Uni<ChampionshipInvitation> cancel(UUID championshipId, UUID invitationId) {
    if (championshipId == null || invitationId == null) {
      return Uni.createFrom().failure(new InvitationNotFoundException());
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
                    return invitations
                        .findByChampionshipForUpdate(championshipId, invitationId)
                        .flatMap(optionalInvitation ->
                            transition(
                                optionalInvitation.orElseThrow(InvitationNotFoundException::new),
                                actor.id(),
                                AccessAuditAction.INVITATION_CANCELLED));
                  });
            }));
  }

  private Uni<ChampionshipInvitation> transitionForRecipient(
      UUID invitationId, AccessAuditAction action) {
    if (invitationId == null) {
      return Uni.createFrom().failure(new InvitationNotFoundException());
    }
    var identity = identities.currentIdentity();
    return unitOfWork.withTransaction(() ->
        users
            .findByIssuerAndSubject(identity.issuer(), identity.subject())
            .flatMap(optionalRecipient -> {
              var recipient =
                  optionalRecipient.orElseThrow(LocalIdentityNotProvisionedException::new);
              return invitations
                  .findByRecipientForUpdate(invitationId, recipient.id())
                  .flatMap(optionalInvitation ->
                      transition(
                          optionalInvitation.orElseThrow(InvitationNotFoundException::new),
                          recipient.id(),
                          action));
            }));
  }

  private Uni<ChampionshipInvitation> transition(
      ChampionshipInvitation invitation, UUID actorUserId, AccessAuditAction action) {
    var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
    final ChampionshipInvitation updated;
    try {
      updated =
          switch (action) {
            case INVITATION_ACCEPTED -> invitation.accept(now);
            case INVITATION_DECLINED -> invitation.decline(now);
            case INVITATION_CANCELLED -> invitation.revoke(now);
            default -> throw new IllegalArgumentException("unsupported invitation action");
          };
    } catch (InvalidInvitationTransitionException exception) {
      return Uni.createFrom().failure(new InvitationConflictException());
    }

    if (updated == invitation) {
      return Uni.createFrom().item(invitation);
    }
    final Uni<Void> persistMembership;
    if (action == AccessAuditAction.INVITATION_ACCEPTED) {
      persistMembership =
          members
              .findByChampionshipAndUser(invitation.championshipId(), actorUserId)
              .flatMap(existing -> {
                if (existing.isPresent()) {
                  return Uni.createFrom().failure(new InvitationConflictException());
                }
                ChampionshipMember collaborator =
                    new ChampionshipMember(
                        invitation.championshipId(),
                        actorUserId,
                        MembershipRole.COLLABORATOR,
                        now,
                        now,
                        0);
                return members.insert(collaborator);
              });
    } else {
      persistMembership = Uni.createFrom().voidItem();
    }

    return invitations
        .update(updated)
        .chain(() -> persistMembership)
        .chain(() ->
            audit.append(
                InvitationAuditEvents.lifecycle(
                    invitation.championshipId(), actorUserId, invitation.id(), action, now)))
        .replaceWith(updated);
  }
}
