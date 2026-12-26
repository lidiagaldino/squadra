package br.com.squadra.infra.persistence.roster.repository;

import br.com.squadra.infra.persistence.roster.entity.TeamRosterMembershipEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class TeamRosterMembershipEntityRepository
    implements PanacheRepositoryBase<TeamRosterMembershipEntity, UUID> {}
