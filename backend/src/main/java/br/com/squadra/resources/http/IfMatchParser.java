package br.com.squadra.resources.http;

import br.com.squadra.application.championship.MembershipVersionPrecondition;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class IfMatchParser {

  private static final Pattern ETAG_VERSION = Pattern.compile("\\\"(0|[1-9][0-9]*)\\\"");

  private IfMatchParser() {}

  public static MembershipVersionPrecondition parse(String ifMatch) {
    if (ifMatch == null) return MembershipVersionPrecondition.missing();
    Matcher matcher = ETAG_VERSION.matcher(ifMatch);
    if (!matcher.matches()) return MembershipVersionPrecondition.malformed();
    try {
      return MembershipVersionPrecondition.present(Long.parseLong(matcher.group(1)));
    } catch (NumberFormatException exception) {
      return MembershipVersionPrecondition.malformed();
    }
  }
}
