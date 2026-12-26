package br.com.squadra.application.invitation.query;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.invitation.InvalidInvitationCursorException;
import br.com.squadra.application.invitation.InvalidInvitationPageSizeException;
import br.com.squadra.application.invitation.InvalidInvitationStatusException;
import br.com.squadra.application.invitation.port.ChampionshipInvitationRepository;
import br.com.squadra.application.invitation.query.model.ChampionshipInvitationSummary;
import br.com.squadra.application.invitation.query.model.InvitationCursor;
import br.com.squadra.application.invitation.query.model.InvitationPage;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.invitation.InvitationListStatus;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class ListChampionshipInvitations {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipInvitationRepository invitations;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ListChampionshipInvitations(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members,
      ChampionshipInvitationRepository invitations,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.identities = identities;
    this.users = users;
    this.members = members;
    this.invitations = invitations;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<InvitationPage<ChampionshipInvitationSummary>> execute(
      UUID championshipId, Integer requestedLimit, String encodedCursor, String requestedStatus) {
    if (championshipId == null) {
      return Uni.createFrom().failure(new IllegalArgumentException("championshipId is required"));
    }
    var identity = identities.currentIdentity();
    return unitOfWork.withSession(() ->
        users
            .findByIssuerAndSubject(identity.issuer(), identity.subject())
            .flatMap(optionalUser -> {
              var user = optionalUser.orElseThrow(LocalIdentityNotProvisionedException::new);
              return members
                  .findByChampionshipAndUser(championshipId, user.id())
                  .flatMap(optionalMembership -> {
                    var membership =
                        optionalMembership.orElseThrow(ChampionshipNotFoundException::new);
                    if (membership.role() != MembershipRole.OWNER) {
                      return Uni.createFrom()
                          .failure(new InsufficientChampionshipPermissionException());
                    }
                    return list(requestedLimit, encodedCursor, requestedStatus, championshipId);
                  });
            }));
  }

  private Uni<InvitationPage<ChampionshipInvitationSummary>> list(
      Integer requestedLimit, String encodedCursor, String requestedStatus, UUID championshipId) {
    int limit = pageSize(requestedLimit);
    Optional<InvitationCursor> cursor = cursor(encodedCursor);
    Optional<InvitationListStatus> status = status(requestedStatus);
    var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
    return invitations
        .listForChampionship(championshipId, status, limit + 1, cursor, now)
        .map(rows -> page(rows, limit));
  }

  private int pageSize(Integer requestedLimit) {
    int limit = requestedLimit == null ? DEFAULT_PAGE_SIZE : requestedLimit;
    if (limit < 1 || limit > MAX_PAGE_SIZE) {
      throw new InvalidInvitationPageSizeException();
    }
    return limit;
  }

  private Optional<InvitationCursor> cursor(String encodedCursor) {
    try {
      return Optional.ofNullable(encodedCursor).map(InvitationCursor::decode);
    } catch (InvalidInvitationCursorException exception) {
      throw exception;
    }
  }

  private Optional<InvitationListStatus> status(String requestedStatus) {
    if (requestedStatus == null) return Optional.empty();
    try {
      return Optional.of(InvitationListStatus.valueOf(requestedStatus));
    } catch (IllegalArgumentException exception) {
      throw new InvalidInvitationStatusException();
    }
  }

  private InvitationPage<ChampionshipInvitationSummary> page(
      List<ChampionshipInvitationSummary> rows, int limit) {
    boolean hasMore = rows.size() > limit;
    List<ChampionshipInvitationSummary> items =
        List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    String nextCursor =
        hasMore
            ? InvitationCursor.encode(
                items.get(items.size() - 1).createdAt(), items.get(items.size() - 1).id())
            : null;
    return new InvitationPage<>(items, nextCursor);
  }
}
