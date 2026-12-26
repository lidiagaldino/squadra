package br.com.squadra.infra.persistence.championship.repository;

import br.com.squadra.infra.persistence.championship.entity.ChampionshipEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class PanacheChampionshipEntityRepository
    implements PanacheRepositoryBase<ChampionshipEntity, UUID> {}
