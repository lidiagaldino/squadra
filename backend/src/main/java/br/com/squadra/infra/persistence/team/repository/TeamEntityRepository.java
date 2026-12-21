package br.com.squadra.infra.persistence.team.repository;

import br.com.squadra.infra.persistence.team.entity.TeamEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class TeamEntityRepository implements PanacheRepositoryBase<TeamEntity, UUID> {}
