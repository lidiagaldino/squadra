package br.com.squadra.infra.persistence.user.repository;

import io.vertx.pgclient.PgException;
import org.hibernate.exception.ConstraintViolationException;

public final class IdentityUniqueConstraint {

  private static final String CONSTRAINT_NAME = "uq_users_issuer_subject";

  private IdentityUniqueConstraint() {}

  public static boolean isViolation(Throwable failure) {
    Throwable cause = failure;
    while (cause != null) {
      if (cause instanceof ConstraintViolationException violation) {
        return CONSTRAINT_NAME.equals(violation.getConstraintName());
      }
      if (cause instanceof PgException postgresFailure) {
        return "23505".equals(postgresFailure.getCode())
            && CONSTRAINT_NAME.equals(postgresFailure.getConstraint());
      }
      cause = cause.getCause();
    }
    return false;
  }
}
