package br.com.squadra.infra.persistence.access;

import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class BusinessAuditEventEntityRepository
    implements PanacheRepositoryBase<BusinessAuditEventEntity, UUID> {}
