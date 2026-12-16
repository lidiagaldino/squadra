package br.com.squadra.application.championship;

public class InvalidChampionshipCursorException extends RuntimeException {

  public InvalidChampionshipCursorException() {
    super("cursor is malformed");
  }
}
