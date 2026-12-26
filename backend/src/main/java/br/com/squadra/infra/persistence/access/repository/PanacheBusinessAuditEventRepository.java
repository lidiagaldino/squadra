package br.com.squadra.infra.persistence.access.repository;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.infra.persistence.access.mapper.BusinessAuditEventEntityMapper;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.Objects;

@ApplicationScoped
public class PanacheBusinessAuditEventRepository implements BusinessAuditEventRepository {

  private final BusinessAuditEventEntityRepository entities;

  @Inject
  public PanacheBusinessAuditEventRepository(BusinessAuditEventEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<Void> append(BusinessAuditEvent event) {
    Objects.requireNonNull(event, "event is required");
    return entities
        .persistAndFlush(BusinessAuditEventEntityMapper.toEntity(event))
        .replaceWithVoid();
  }
}
