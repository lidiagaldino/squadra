package br.com.squadra.infra.persistence.category.repository;

import io.vertx.pgclient.PgException;
import org.hibernate.exception.ConstraintViolationException;

final class CategoryConstraintViolation {

  private CategoryConstraintViolation() {}

  static String constraintName(Throwable failure) {
    Throwable current = failure;
    while (current != null) {
      if (current instanceof ConstraintViolationException violation) {
        return violation.getConstraintName();
      }
      if (current instanceof PgException postgres) {
        return postgres.getConstraint();
      }
      current = current.getCause();
    }
    return null;
  }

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
