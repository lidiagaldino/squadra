package br.com.squadra.infra.persistence.access.repository;

import br.com.squadra.infra.persistence.access.entity.AccessAuditEventEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;

@ApplicationScoped
public class PanacheAccessAuditEventEntityRepository
    implements PanacheRepositoryBase<AccessAuditEventEntity, java.util.UUID> {}
