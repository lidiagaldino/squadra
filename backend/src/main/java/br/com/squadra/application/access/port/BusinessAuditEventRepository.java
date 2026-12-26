package br.com.squadra.application.access.port;

import br.com.squadra.domain.access.BusinessAuditEvent;
import io.smallrye.mutiny.Uni;

public interface BusinessAuditEventRepository {

  /** Append the event in the same reactive transaction as the business mutation. */
  Uni<Void> append(BusinessAuditEvent event);
}
