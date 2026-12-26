package br.com.squadra.resources.v1.championship.request;

import br.com.squadra.application.championship.command.model.ChampionshipPatch;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Iterator;
import java.util.Set;

public final class ChampionshipPatchRequest {

  private static final Set<String> ALLOWED_FIELDS =
      Set.of("name", "description", "startDate", "endDate", "location", "timeZone");

  private ChampionshipPatchRequest() {}

  public static ChampionshipPatch parse(JsonNode value) {
    if (value == null || !value.isObject()) {
      throw new InvalidChampionshipRequestException("Informe um objeto de atualização válido.");
    }
    Iterator<String> fields = value.fieldNames();
    while (fields.hasNext()) {
      if (!ALLOWED_FIELDS.contains(fields.next())) {
        throw new InvalidChampionshipRequestException("A requisição contém campos não permitidos.");
      }
    }

    return new ChampionshipPatch(
        text(value, "name", false),
        text(value, "description", true),
        date(value, "startDate"),
        date(value, "endDate"),
        text(value, "location", true),
        text(value, "timeZone", false));
  }

  private static ChampionshipPatch.Field<String> text(
      JsonNode object, String field, boolean nullable) {
    if (!object.has(field)) return ChampionshipPatch.Field.omitted();
    JsonNode value = object.get(field);
    if (value.isNull()) {
      if (!nullable) {
        throw new InvalidChampionshipRequestException(
            "Informe um valor válido para " + field + ".");
      }
      return ChampionshipPatch.Field.supplied(null);
    }
    if (!value.isTextual()) {
      throw new InvalidChampionshipRequestException("Informe um valor válido para " + field + ".");
    }
    return ChampionshipPatch.Field.supplied(value.textValue());
  }

  private static ChampionshipPatch.Field<LocalDate> date(JsonNode object, String field) {
    if (!object.has(field)) return ChampionshipPatch.Field.omitted();
    JsonNode value = object.get(field);
    if (value.isNull()) return ChampionshipPatch.Field.supplied(null);
    if (!value.isTextual()) {
      throw new InvalidChampionshipRequestException("Informe uma data válida para " + field + ".");
    }
    try {
      return ChampionshipPatch.Field.supplied(LocalDate.parse(value.textValue()));
    } catch (DateTimeParseException exception) {
      throw new InvalidChampionshipRequestException("Informe uma data válida para " + field + ".");
    }
  }
}
