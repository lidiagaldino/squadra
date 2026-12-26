package br.com.squadra.infra.persistence.roster.repository;

import io.vertx.pgclient.PgException;
import org.hibernate.exception.ConstraintViolationException;

final class RosterConstraintViolation {

  private RosterConstraintViolation() {}

  static String constraintName(Throwable failure) {
    Throwable current = failure;
    while (current != null) {
      if (current instanceof ConstraintViolationException violation) {
        return violation.getConstraintName();
      }
      if (current instanceof PgException postgres) return postgres.getConstraint();
      current = current.getCause();
    }
    return null;
  }

  static String sqlState(Throwable failure) {
    Throwable current = failure;
    while (current != null) {
      if (current instanceof PgException postgres) return postgres.getCode();
      if (current instanceof ConstraintViolationException violation
          && violation.getSQLException() != null) {
        return violation.getSQLException().getSQLState();
      }
      current = current.getCause();
    }
    return null;
  }
}
