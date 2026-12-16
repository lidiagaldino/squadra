package br.com.squadra.resources.v1;

public final class InvalidChampionshipRequestException extends RuntimeException {
  public InvalidChampionshipRequestException(String message) {
    super(message);
  }
}
