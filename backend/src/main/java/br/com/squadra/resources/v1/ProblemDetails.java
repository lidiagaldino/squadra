package br.com.squadra.resources.v1;

public record ProblemDetails(String type, String title, int status, String detail) {

  public static ProblemDetails of(int status, String title, String detail) {
    return new ProblemDetails("about:blank", title, status, detail);
  }
}
