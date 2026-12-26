package br.com.squadra.resources.http;

public final class EntityTags {

  private EntityTags() {}

  public static String quoteVersion(long version) {
    return "\"" + version + "\"";
  }
}
