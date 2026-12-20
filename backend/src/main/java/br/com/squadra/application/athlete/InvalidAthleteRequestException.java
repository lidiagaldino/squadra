package br.com.squadra.application.athlete;

public final class InvalidAthleteRequestException extends IllegalArgumentException {

  public InvalidAthleteRequestException() {
    super("Invalid athlete request");
  }
}
