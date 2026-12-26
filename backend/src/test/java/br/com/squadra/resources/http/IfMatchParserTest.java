package br.com.squadra.resources.http;

import static org.junit.jupiter.api.Assertions.assertEquals;

import br.com.squadra.application.championship.MembershipVersionPrecondition;
import org.junit.jupiter.api.Test;

class IfMatchParserTest {

  @Test
  void parsesOnlyOneStrongDecimalVersionTag() {
    assertEquals(MembershipVersionPrecondition.present(0), IfMatchParser.parse("\"0\""));
    assertEquals(
        MembershipVersionPrecondition.present(Long.MAX_VALUE),
        IfMatchParser.parse("\"9223372036854775807\""));
    assertEquals(MembershipVersionPrecondition.missing(), IfMatchParser.parse(null));
    for (String malformed :
        new String[] {
          "", "0", "W/\"1\"", "*", "\"01\"", "\"-1\"", "\"1\",\"2\"", "\"9223372036854775808\""
        }) {
      assertEquals(MembershipVersionPrecondition.malformed(), IfMatchParser.parse(malformed));
    }
  }
}
