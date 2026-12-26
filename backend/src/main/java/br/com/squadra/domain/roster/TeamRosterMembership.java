package br.com.squadra.domain.roster;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record TeamRosterMembership(
    UUID id,
    UUID championshipId,
    UUID categoryId,
    UUID teamId,
    UUID athleteId,
    Integer shirtNumber,
    Instant associatedAt,
    Instant removedAt,
    long version) {

  public TeamRosterMembership {
    Objects.requireNonNull(id, "id is required");
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(categoryId, "categoryId is required");
    Objects.requireNonNull(teamId, "teamId is required");
    Objects.requireNonNull(athleteId, "athleteId is required");
    Objects.requireNonNull(associatedAt, "associatedAt is required");
    validateShirtNumber(shirtNumber);
    if (removedAt != null && removedAt.isBefore(associatedAt)) {
      throw new InvalidTeamRosterMembershipException();
    }
    if (version < 0) throw new InvalidTeamRosterMembershipException();
  }

  public static TeamRosterMembership associate(
      UUID id,
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      UUID athleteId,
      Integer shirtNumber,
      Instant associatedAt) {
    return new TeamRosterMembership(
        id, championshipId, categoryId, teamId, athleteId, shirtNumber, associatedAt, null, 0);
  }

  public boolean active() {
    return removedAt == null;
  }

  public TeamRosterMembership withShirtNumber(Integer updatedShirtNumber) {
    if (!active()) throw new InvalidTeamRosterMembershipException();
    validateShirtNumber(updatedShirtNumber);
    return new TeamRosterMembership(
        id,
        championshipId,
        categoryId,
        teamId,
        athleteId,
        updatedShirtNumber,
        associatedAt,
        null,
        version);
  }

  public TeamRosterMembership remove(Instant at) {
    Objects.requireNonNull(at, "removal time is required");
    if (!active() || at.isBefore(associatedAt)) {
      throw new InvalidTeamRosterMembershipException();
    }
    return new TeamRosterMembership(
        id, championshipId, categoryId, teamId, athleteId, shirtNumber, associatedAt, at, version);
  }

  private static void validateShirtNumber(Integer value) {
    if (value != null && (value < 0 || value > 99)) {
      throw new InvalidTeamRosterMembershipException();
    }
  }
}
