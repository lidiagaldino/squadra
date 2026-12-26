package br.com.squadra.application.championship.command.model;

public record ChampionshipPatch(
    Field<String> name,
    Field<String> description,
    Field<java.time.LocalDate> startDate,
    Field<java.time.LocalDate> endDate,
    Field<String> location,
    Field<String> timeZone) {

  public record Field<T>(boolean supplied, T value) {
    public static <T> Field<T> omitted() {
      return new Field<>(false, null);
    }

    public static <T> Field<T> supplied(T value) {
      return new Field<>(true, value);
    }
  }

  public boolean isEmpty() {
    return !name.supplied()
        && !description.supplied()
        && !startDate.supplied()
        && !endDate.supplied()
        && !location.supplied()
        && !timeZone.supplied();
  }
}
