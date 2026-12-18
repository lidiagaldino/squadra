package br.com.squadra.domain.category;

public final class InvalidCategoryQueryException extends RuntimeException {
  public InvalidCategoryQueryException() {
    super("Category search query must contain between 1 and 100 normalized characters");
  }
}
