package br.com.squadra.infra.persistence.invitation;

import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class ChampionshipInvitationEntityRepository
    implements PanacheRepositoryBase<ChampionshipInvitationEntity, UUID> {}
