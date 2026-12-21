package br.com.squadra.infra.persistence.invitation.repository;

import io.vertx.pgclient.PgException;
import org.hibernate.exception.ConstraintViolationException;

final class InvitationConstraintViolation {

  private InvitationConstraintViolation() {}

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
}
