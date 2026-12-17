package br.com.squadra.infra.persistence.access;

import br.com.squadra.application.access.AccessAuditEventRepository;
import br.com.squadra.domain.access.AccessAuditEvent;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.Objects;

@ApplicationScoped
public class PanacheAccessAuditEventRepository implements AccessAuditEventRepository {

  private final PanacheAccessAuditEventEntityRepository entities;

  @Inject
  public PanacheAccessAuditEventRepository(PanacheAccessAuditEventEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<Void> append(AccessAuditEvent event) {
    Objects.requireNonNull(event, "event is required");
    return entities.persistAndFlush(AccessAuditEventEntityMapper.toEntity(event)).replaceWithVoid();
  }
}
