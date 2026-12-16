package br.com.squadra.infra.persistence.championship;

import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;

@ApplicationScoped
public class PanacheChampionshipMemberEntityRepository
    implements PanacheRepositoryBase<ChampionshipMemberEntity, ChampionshipMemberEntity.Key> {}
