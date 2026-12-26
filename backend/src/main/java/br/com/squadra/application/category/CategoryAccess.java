package br.com.squadra.application.category;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.port.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.UUID;

/** Resolves current category access from the persisted local membership and grants. */
@ApplicationScoped
public class CategoryAccess {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipMemberPermissionRepository permissions;

  @Inject
  public CategoryAccess(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members,
      ChampionshipMemberPermissionRepository permissions) {
    this.identities = identities;
    this.users = users;
    this.members = members;
    this.permissions = permissions;
  }

  public Uni<UUID> requireRead(UUID championshipId) {
    return currentUserId()
        .flatMap(userId ->
            members
                .findByChampionshipAndUser(championshipId, userId)
                .map(optional -> {
                  optional.orElseThrow(ChampionshipNotFoundException::new);
                  return userId;
                }));
  }

  public Uni<UUID> requireManage(UUID championshipId) {
    return currentUserId()
        .flatMap(userId ->
            members
                .findByChampionshipAndUser(championshipId, userId)
                .map(optional -> optional.orElseThrow(ChampionshipNotFoundException::new))
                .flatMap(member -> {
                  if (member.role() == MembershipRole.OWNER) {
                    return Uni.createFrom().item(userId);
                  }
                  return permissions
                      .findForMember(championshipId, userId)
                      .map(grants -> {
                        if (!grants.contains(MembershipPermission.MANAGE_CATEGORIES)) {
                          throw new InsufficientChampionshipPermissionException();
                        }
                        return userId;
                      });
                }));
  }

  private Uni<UUID> currentUserId() {
    var identity = identities.currentIdentity();
    return users
        .findByIssuerAndSubject(identity.issuer(), identity.subject())
        .map(optional -> optional.orElseThrow(LocalIdentityNotProvisionedException::new))
        .map(user -> user.id());
  }
}
