package br.com.squadra.infra.persistence.team;

import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class TeamEntityRepository implements PanacheRepositoryBase<TeamEntity, UUID> {}
