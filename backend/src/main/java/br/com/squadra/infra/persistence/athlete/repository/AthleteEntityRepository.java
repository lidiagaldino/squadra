package br.com.squadra.infra.persistence.athlete.repository;

import br.com.squadra.infra.persistence.athlete.entity.AthleteEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class AthleteEntityRepository implements PanacheRepositoryBase<AthleteEntity, UUID> {}
