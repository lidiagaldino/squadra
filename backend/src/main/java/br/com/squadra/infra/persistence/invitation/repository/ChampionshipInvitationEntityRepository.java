package br.com.squadra.infra.persistence.invitation.repository;

import br.com.squadra.infra.persistence.invitation.entity.ChampionshipInvitationEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class ChampionshipInvitationEntityRepository
    implements PanacheRepositoryBase<ChampionshipInvitationEntity, UUID> {}
