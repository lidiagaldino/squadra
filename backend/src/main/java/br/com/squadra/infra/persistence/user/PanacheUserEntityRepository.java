package br.com.squadra.infra.persistence.user;

import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class PanacheUserEntityRepository implements PanacheRepositoryBase<UserEntity, UUID> {}
