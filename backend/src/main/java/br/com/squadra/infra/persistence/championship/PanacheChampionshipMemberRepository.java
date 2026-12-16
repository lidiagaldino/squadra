package br.com.squadra.infra.persistence.championship;

import br.com.squadra.application.championship.ChampionshipMemberRepository;
import br.com.squadra.domain.championship.ChampionshipMember;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

@ApplicationScoped
public class PanacheChampionshipMemberRepository implements ChampionshipMemberRepository {

  private final PanacheChampionshipMemberEntityRepository entities;

  @Inject
  public PanacheChampionshipMemberRepository(PanacheChampionshipMemberEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<Void> insert(ChampionshipMember member) {
    return entities
        .persistAndFlush(ChampionshipMemberEntityMapper.toEntity(member))
        .replaceWithVoid();
  }
}
