package br.com.squadra.resources.v1.championship.request;

public final class InvalidChampionshipRequestException extends RuntimeException {
  public InvalidChampionshipRequestException(String message) {
    super(message);
  }
}
