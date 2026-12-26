package br.com.squadra.infra.persistence.user.repository;

import br.com.squadra.infra.persistence.user.entity.UserEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class PanacheUserEntityRepository implements PanacheRepositoryBase<UserEntity, UUID> {}
