package br.com.squadra.infra.persistence.championship.repository;

import br.com.squadra.infra.persistence.championship.entity.ChampionshipMemberEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;

@ApplicationScoped
public class PanacheChampionshipMemberEntityRepository
    implements PanacheRepositoryBase<ChampionshipMemberEntity, ChampionshipMemberEntity.Key> {}
