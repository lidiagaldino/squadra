package br.com.squadra.application.championship;

public class InvalidChampionshipPageSizeException extends RuntimeException {

  public InvalidChampionshipPageSizeException() {
    super("page size must be between 1 and 100");
  }
}
