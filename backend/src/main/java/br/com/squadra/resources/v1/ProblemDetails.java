package br.com.squadra.resources.v1;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProblemDetails(String type, String title, int status, String detail, String code) {

  public static ProblemDetails of(int status, String title, String detail) {
    return new ProblemDetails("about:blank", title, status, detail, null);
  }

  public static ProblemDetails of(int status, String title, String detail, String code) {
    return new ProblemDetails("about:blank", title, status, detail, code);
  }
}
