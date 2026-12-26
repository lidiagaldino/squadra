package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.infra.persistence.user.repository.IdentityUniqueConstraint;
import java.sql.SQLException;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;

class IdentityUniqueConstraintTest {

  @Test
  void recognizesOnlyTheIssuerSubjectConstraint() {
    var expected =
        new ConstraintViolationException(
            "duplicate identity",
            new SQLException("duplicate", "23505"),
            "uq_users_issuer_subject");
    var unrelated =
        new ConstraintViolationException(
            "duplicate other value", new SQLException("duplicate", "23505"), "uq_other");

    assertTrue(IdentityUniqueConstraint.isViolation(new RuntimeException(expected)));
    assertFalse(IdentityUniqueConstraint.isViolation(unrelated));
    assertFalse(IdentityUniqueConstraint.isViolation(new IllegalStateException("unrelated")));
  }
}
