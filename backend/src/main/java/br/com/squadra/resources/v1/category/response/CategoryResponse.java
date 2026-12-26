package br.com.squadra.resources.v1.category.response;

import br.com.squadra.domain.category.Category;
import java.time.Instant;
import java.util.UUID;

public record CategoryResponse(
    UUID id,
    UUID championshipId,
    String name,
    long teamCount,
    Instant createdAt,
    Instant updatedAt,
    long version) {

  public static CategoryResponse from(Category category) {
    return new CategoryResponse(
        category.id(),
        category.championshipId(),
        category.name(),
        category.teamCount(),
        category.createdAt(),
        category.updatedAt(),
        category.version());
  }
}
