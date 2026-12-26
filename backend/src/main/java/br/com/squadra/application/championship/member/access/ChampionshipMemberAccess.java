package br.com.squadra.application.championship.member.access;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipRole;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.UUID;

@ApplicationScoped
public class ChampionshipMemberAccess {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;

  @Inject
  public ChampionshipMemberAccess(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members) {
    this.identities = identities;
    this.users = users;
    this.members = members;
  }

  public Uni<UUID> owner(UUID championshipId, boolean forUpdate) {
    return currentUserId()
        .flatMap(userId ->
            (forUpdate
                    ? members.findByChampionshipAndUserForUpdate(championshipId, userId)
                    : members.findByChampionshipAndUser(championshipId, userId))
                .map(optional -> optional.orElseThrow(ChampionshipNotFoundException::new))
                .map(member -> {
                  if (member.role() != MembershipRole.OWNER) {
                    throw new InsufficientChampionshipPermissionException();
                  }
                  return userId;
                }));
  }

  public Uni<ChampionshipMember> currentMember(UUID championshipId) {
    return currentUserId()
        .flatMap(userId ->
            members
                .findByChampionshipAndUser(championshipId, userId)
                .map(optional -> optional.orElseThrow(ChampionshipNotFoundException::new)));
  }

  private Uni<UUID> currentUserId() {
    var identity = identities.currentIdentity();
    return users
        .findByIssuerAndSubject(identity.issuer(), identity.subject())
        .map(optional -> optional.orElseThrow(LocalIdentityNotProvisionedException::new).id());
  }
}
