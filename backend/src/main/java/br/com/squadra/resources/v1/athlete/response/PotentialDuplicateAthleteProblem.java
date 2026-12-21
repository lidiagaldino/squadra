package br.com.squadra.resources.v1.athlete.response;

import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.roster.query.model.CurrentAthleteAssociation;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record PotentialDuplicateAthleteProblem(
    String type, String title, int status, String detail, String code, List<Candidate> candidates) {

  public PotentialDuplicateAthleteProblem {
    candidates = List.copyOf(candidates);
  }

  public static PotentialDuplicateAthleteProblem from(PotentialDuplicateAthleteException failure) {
    return from(failure, Map.of());
  }

  public static PotentialDuplicateAthleteProblem from(
      PotentialDuplicateAthleteException failure,
      Map<UUID, List<CurrentAthleteAssociation>> currentAssociations) {
    return new PotentialDuplicateAthleteProblem(
        "about:blank",
        "Possível atleta duplicada",
        409,
        "Revise os cadastros equivalentes ou confirme uma homônima legítima.",
        "POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION",
        failure.candidates().stream()
            .map(athlete ->
                new Candidate(
                    athlete.id(),
                    athlete.fullName(),
                    currentAssociations.getOrDefault(athlete.id(), List.of()).stream()
                        .map(AthleteAssociationResponse::from)
                        .toList()))
            .toList());
  }

  public record Candidate(
      UUID id, String fullName, List<AthleteAssociationResponse> currentAssociations) {
    public Candidate {
      currentAssociations = List.copyOf(currentAssociations);
    }
  }
}
