package br.com.squadra.domain.category;

public final class InvalidCategoryException extends RuntimeException {
  public InvalidCategoryException() {
    super("Category name must contain between 2 and 60 normalized characters");
  }
}
