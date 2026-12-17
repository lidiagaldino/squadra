package br.com.squadra.application.championship;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class MembershipPrecondition {

  private static final Pattern ETAG_VERSION = Pattern.compile("\\\"(0|[1-9][0-9]*)\\\"");

  private MembershipPrecondition() {}

  public static long expectedVersion(String ifMatch) {
    if (ifMatch == null) throw new MissingMembershipPreconditionException();
    Matcher matcher = ETAG_VERSION.matcher(ifMatch);
    if (!matcher.matches()) throw new InvalidMembershipPreconditionException();
    try {
      return Long.parseLong(matcher.group(1));
    } catch (NumberFormatException exception) {
      throw new InvalidMembershipPreconditionException();
    }
  }
}
