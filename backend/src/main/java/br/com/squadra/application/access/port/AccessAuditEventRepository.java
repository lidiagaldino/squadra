package br.com.squadra.application.access.port;

import br.com.squadra.domain.access.AccessAuditEvent;
import io.smallrye.mutiny.Uni;

public interface AccessAuditEventRepository {

  /** Append the event inside the same reactive transaction as the access mutation. */
  Uni<Void> append(AccessAuditEvent event);
}
