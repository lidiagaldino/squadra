package br.com.squadra.resources.v1.member.response;

import br.com.squadra.application.championship.member.query.model.ChampionshipMemberSummary;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public record ChampionshipMemberResponse(
    UUID userId,
    String role,
    Set<String> permissions,
    List<String> effectivePermissions,
    Instant createdAt,
    Instant updatedAt,
    long version) {

  public ChampionshipMemberResponse {
    permissions = Set.copyOf(permissions);
    effectivePermissions = List.copyOf(effectivePermissions);
  }

  public static ChampionshipMemberResponse from(ChampionshipMemberSummary summary) {
    return new ChampionshipMemberResponse(
        summary.userId(),
        summary.role(),
        summary.permissions().stream().map(Enum::name).collect(java.util.stream.Collectors.toSet()),
        summary.effectivePermissions().stream().map(Enum::name).toList(),
        summary.createdAt(),
        summary.updatedAt(),
        summary.version());
  }
}
