package br.com.squadra.resources.v1;

import com.fasterxml.jackson.databind.JsonNode;

public record TeamCreateRequest(String name, String justification) {

  public static TeamCreateRequest parse(JsonNode body) {
    CategoryCreateRequest.requireAllowedFields(body);
    return new TeamCreateRequest(
        CategoryCreateRequest.text(body, "name"),
        CategoryCreateRequest.text(body, "justification"));
  }
}
