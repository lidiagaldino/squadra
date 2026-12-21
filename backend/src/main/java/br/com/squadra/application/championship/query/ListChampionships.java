package br.com.squadra.application.championship.query;

import br.com.squadra.application.championship.InvalidChampionshipCursorException;
import br.com.squadra.application.championship.InvalidChampionshipPageSizeException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.application.championship.port.ChampionshipQueryRepository;
import br.com.squadra.application.championship.query.model.ChampionshipListItem;
import br.com.squadra.application.championship.query.model.ChampionshipPage;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

@ApplicationScoped
public class ListChampionships {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipQueryRepository championships;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public ListChampionships(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipQueryRepository championships,
      ReactiveUnitOfWork unitOfWork) {
    this.identities = identities;
    this.users = users;
    this.championships = championships;
    this.unitOfWork = unitOfWork;
  }

  public Uni<ChampionshipPage> execute(Integer requestedLimit, String encodedCursor) {
    int limit = requestedLimit == null ? DEFAULT_PAGE_SIZE : requestedLimit;
    if (limit < 1 || limit > MAX_PAGE_SIZE) {
      return Uni.createFrom().failure(new InvalidChampionshipPageSizeException());
    }
    final Optional<ChampionshipCursor> cursor;
    try {
      cursor = Optional.ofNullable(encodedCursor).map(ChampionshipCursor::decode);
    } catch (InvalidChampionshipCursorException exception) {
      return Uni.createFrom().failure(exception);
    }

    var identity = identities.currentIdentity();
    return unitOfWork.withSession(() ->
        users
            .findByIssuerAndSubject(identity.issuer(), identity.subject())
            .flatMap(optionalUser -> {
              var user = optionalUser.orElseThrow(LocalIdentityNotProvisionedException::new);
              return championships
                  .listByMember(user.id(), limit + 1, cursor)
                  .map(rows -> page(rows, limit));
            }));
  }

  private ChampionshipPage page(List<ChampionshipListItem> rows, int limit) {
    Objects.requireNonNull(rows, "rows are required");
    boolean hasMore = rows.size() > limit;
    List<ChampionshipListItem> items = List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    String nextCursor =
        hasMore
            ? ChampionshipCursor.encode(
                items.get(items.size() - 1).createdAt(), items.get(items.size() - 1).id())
            : null;
    return new ChampionshipPage(items, nextCursor);
  }
}
