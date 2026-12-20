package br.com.squadra.domain.athlete;

public final class InvalidAthleteException extends RuntimeException {

  public InvalidAthleteException() {
    super("Athlete name must contain between 2 and 120 characters");
  }
}
