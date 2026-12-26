package br.com.squadra.infra.persistence.athlete.repository;

import io.vertx.pgclient.PgException;
import org.hibernate.exception.ConstraintViolationException;

final class AthleteConstraintViolation {

  private AthleteConstraintViolation() {}

  static boolean isForeignKeyViolation(Throwable failure) {
    Throwable current = failure;
    while (current != null) {
      if (current instanceof PgException postgres
          && ("23503".equals(postgres.getCode()) || "23001".equals(postgres.getCode()))) {
        return true;
      }
      if (current instanceof ConstraintViolationException violation
          && violation.getSQLException() != null
          && ("23503".equals(violation.getSQLException().getSQLState())
              || "23001".equals(violation.getSQLException().getSQLState()))) {
        return true;
      }
      current = current.getCause();
    }
    return false;
  }
}
