package br.com.squadra.infra.persistence.roster;

import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class TeamRosterMembershipEntityRepository
    implements PanacheRepositoryBase<TeamRosterMembershipEntity, UUID> {}
