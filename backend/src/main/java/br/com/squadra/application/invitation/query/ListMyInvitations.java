package br.com.squadra.application.invitation.query;

import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.invitation.InvalidInvitationPageSizeException;
import br.com.squadra.application.invitation.InvalidInvitationStatusException;
import br.com.squadra.application.invitation.port.ChampionshipInvitationRepository;
import br.com.squadra.application.invitation.query.model.InvitationCursor;
import br.com.squadra.application.invitation.query.model.InvitationPage;
import br.com.squadra.application.invitation.query.model.ReceivedInvitationSummary;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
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
public class ListMyInvitations {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipInvitationRepository invitations;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ListMyInvitations(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipInvitationRepository invitations,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.identities = identities;
    this.users = users;
    this.invitations = invitations;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<InvitationPage<ReceivedInvitationSummary>> execute(
      Integer requestedLimit, String encodedCursor, String requestedStatus) {
    var identity = identities.currentIdentity();
    return unitOfWork.withSession(() ->
        users
            .findByIssuerAndSubject(identity.issuer(), identity.subject())
            .flatMap(optionalUser -> {
              var user = optionalUser.orElseThrow(LocalIdentityNotProvisionedException::new);
              return list(requestedLimit, encodedCursor, requestedStatus, user.id());
            }));
  }

  private Uni<InvitationPage<ReceivedInvitationSummary>> list(
      Integer requestedLimit, String encodedCursor, String requestedStatus, UUID recipientUserId) {
    int limit = pageSize(requestedLimit);
    Optional<InvitationCursor> cursor = cursor(encodedCursor);
    Optional<InvitationListStatus> status = status(requestedStatus);
    var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
    return invitations
        .listForRecipient(recipientUserId, status, limit + 1, cursor, now)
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
    return Optional.ofNullable(encodedCursor).map(InvitationCursor::decode);
  }

  private Optional<InvitationListStatus> status(String requestedStatus) {
    if (requestedStatus == null) return Optional.empty();
    try {
      return Optional.of(InvitationListStatus.valueOf(requestedStatus));
    } catch (IllegalArgumentException exception) {
      throw new InvalidInvitationStatusException();
    }
  }

  private InvitationPage<ReceivedInvitationSummary> page(
      List<ReceivedInvitationSummary> rows, int limit) {
    boolean hasMore = rows.size() > limit;
    List<ReceivedInvitationSummary> items =
        List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    String nextCursor =
        hasMore
            ? InvitationCursor.encode(
                items.get(items.size() - 1).createdAt(), items.get(items.size() - 1).id())
            : null;
    return new InvitationPage<>(items, nextCursor);
  }
}
