package br.com.squadra.infra.persistence.access;

import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;

@ApplicationScoped
public class PanacheAccessAuditEventEntityRepository
    implements PanacheRepositoryBase<AccessAuditEventEntity, java.util.UUID> {}
