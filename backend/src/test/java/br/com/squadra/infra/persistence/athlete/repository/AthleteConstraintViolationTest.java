package br.com.squadra.infra.persistence.athlete.repository;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;

class AthleteConstraintViolationTest {

  @Test
  void recognizesForeignKeyAndRestrictStatesThroughNestedHibernateFailures() {
    assertTrue(isViolation("23503"));
    assertTrue(isViolation("23001"));
    assertTrue(isViolation("23503", true));
  }

  @Test
  void doesNotTreatOtherOrMissingSqlStatesAsDependencies() {
    assertFalse(isViolation("23505"));
    assertFalse(isViolation(null));
    assertFalse(AthleteConstraintViolation.isForeignKeyViolation(new IllegalStateException()));
  }

  private boolean isViolation(String sqlState) {
    return isViolation(sqlState, false);
  }

  private boolean isViolation(String sqlState, boolean wrap) {
    var failure =
        new ConstraintViolationException(
            "database constraint", new SQLException("constraint", sqlState), "fk_athlete_roster");
    return AthleteConstraintViolation.isForeignKeyViolation(
        wrap ? new IllegalStateException("reactive wrapper", failure) : failure);
  }
}
