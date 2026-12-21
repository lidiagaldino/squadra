package br.com.squadra.resources.v1.championship.request;

import br.com.squadra.domain.championship.Championship;
import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonSetter;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

public class CreateChampionshipRequest {

  public String name;
  public String description;
  public String startDate;
  public String endDate;
  public String location;
  public String timeZone = Championship.DEFAULT_TIME_ZONE;
  private boolean containsUnsupportedFields;
  private boolean timeZoneWasProvided;

  @JsonSetter("timeZone")
  public void setTimeZone(String timeZone) {
    this.timeZoneWasProvided = true;
    this.timeZone = timeZone;
  }

  @JsonAnySetter
  public void captureUnsupportedField(String fieldName, Object ignoredValue) {
    containsUnsupportedFields = true;
  }

  public boolean containsUnsupportedFields() {
    return containsUnsupportedFields;
  }

  public boolean hasExplicitNullTimeZone() {
    return timeZoneWasProvided && timeZone == null;
  }

  public LocalDate parsedStartDate() {
    return parseDate(startDate);
  }

  public LocalDate parsedEndDate() {
    return parseDate(endDate);
  }

  private LocalDate parseDate(String value) {
    if (value == null) {
      return null;
    }
    if (value.isBlank()) {
      throw new InvalidChampionshipRequestException("Datas inválidas.");
    }
    try {
      return LocalDate.parse(value);
    } catch (DateTimeParseException exception) {
      throw new InvalidChampionshipRequestException("Datas inválidas.");
    }
  }
}
