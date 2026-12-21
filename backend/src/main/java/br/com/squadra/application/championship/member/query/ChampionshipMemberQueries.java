package br.com.squadra.application.championship.member.query;

import br.com.squadra.application.championship.InvalidChampionshipCursorException;
import br.com.squadra.application.championship.InvalidChampionshipPageSizeException;
import br.com.squadra.application.championship.MembershipNotFoundException;
import br.com.squadra.application.championship.member.access.ChampionshipMemberAccess;
import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.application.championship.member.query.model.ChampionshipMemberPage;
import br.com.squadra.application.championship.member.query.model.ChampionshipMemberSummary;
import br.com.squadra.application.championship.port.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.championship.ChampionshipMember;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class ChampionshipMemberQueries {

  private final ChampionshipMemberAccess access;
  private final ChampionshipMemberRepository members;
  private final ChampionshipMemberPermissionRepository permissions;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public ChampionshipMemberQueries(
      ChampionshipMemberAccess access,
      ChampionshipMemberRepository members,
      ChampionshipMemberPermissionRepository permissions,
      ReactiveUnitOfWork unitOfWork) {
    this.access = access;
    this.members = members;
    this.permissions = permissions;
    this.unitOfWork = unitOfWork;
  }

  public Uni<ChampionshipMemberPage> list(
      UUID championshipId, Integer requestedLimit, String encodedCursor) {
    int limit = requestedLimit == null ? 20 : requestedLimit;
    if (limit < 1 || limit > 100) {
      return Uni.createFrom().failure(new InvalidChampionshipPageSizeException());
    }
    final Optional<ChampionshipCursor> cursor;
    try {
      cursor = Optional.ofNullable(encodedCursor).map(ChampionshipCursor::decode);
    } catch (InvalidChampionshipCursorException exception) {
      return Uni.createFrom().failure(exception);
    }
    return unitOfWork.withSession(() ->
        access
            .owner(championshipId, false)
            .flatMap(ignored ->
                members
                    .listByChampionship(championshipId, limit + 1, cursor)
                    .flatMap(rows -> page(championshipId, rows, limit))));
  }

  public Uni<ChampionshipMemberSummary> me(UUID championshipId) {
    return unitOfWork.withSession(() ->
        access
            .currentMember(championshipId)
            .flatMap(member ->
                permissions
                    .findForMember(championshipId, member.userId())
                    .map(grants -> ChampionshipMemberSummary.from(member, grants))));
  }

  public Uni<ChampionshipMemberSummary> get(UUID championshipId, UUID memberUserId) {
    return unitOfWork.withSession(() ->
        access
            .owner(championshipId, false)
            .flatMap(ignored ->
                members
                    .findByChampionshipAndUser(championshipId, memberUserId)
                    .map(optional -> optional.orElseThrow(MembershipNotFoundException::new))
                    .flatMap(member ->
                        permissions
                            .findForMember(championshipId, memberUserId)
                            .map(grants -> ChampionshipMemberSummary.from(member, grants)))));
  }

  private Uni<ChampionshipMemberPage> page(
      UUID championshipId, List<ChampionshipMember> rows, int limit) {
    boolean hasMore = rows.size() > limit;
    List<ChampionshipMember> selected = List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    List<UUID> userIds = selected.stream().map(ChampionshipMember::userId).toList();
    return permissions
        .findForMembers(championshipId, userIds)
        .map(grants -> {
          List<ChampionshipMemberSummary> summaries =
              selected.stream()
                  .map(member ->
                      ChampionshipMemberSummary.from(
                          member, grants.getOrDefault(member.userId(), Set.of())))
                  .toList();
          String nextCursor =
              hasMore
                  ? ChampionshipCursor.encode(
                      selected.get(selected.size() - 1).createdAt(),
                      selected.get(selected.size() - 1).userId())
                  : null;
          return new ChampionshipMemberPage(summaries, nextCursor);
        });
  }
}
