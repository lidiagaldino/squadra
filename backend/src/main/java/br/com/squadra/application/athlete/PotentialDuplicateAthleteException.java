package br.com.squadra.application.athlete;

import br.com.squadra.domain.athlete.Athlete;
import java.util.List;

public final class PotentialDuplicateAthleteException extends RuntimeException {

  private final List<Athlete> candidates;

  public PotentialDuplicateAthleteException(List<Athlete> candidates) {
    super("Equivalent athlete names require explicit confirmation");
    if (candidates == null || candidates.isEmpty()) {
      throw new IllegalArgumentException("duplicate candidates are required");
    }
    this.candidates = List.copyOf(candidates);
  }

  public List<Athlete> candidates() {
    return candidates;
  }
}
