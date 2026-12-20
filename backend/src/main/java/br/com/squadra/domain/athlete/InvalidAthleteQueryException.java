package br.com.squadra.domain.athlete;

public final class InvalidAthleteQueryException extends RuntimeException {

  public InvalidAthleteQueryException() {
    super("Athlete search query must contain between 1 and 100 characters");
  }
}
