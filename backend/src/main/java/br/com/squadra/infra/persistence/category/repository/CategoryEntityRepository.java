package br.com.squadra.infra.persistence.category.repository;

import br.com.squadra.infra.persistence.category.entity.CategoryEntity;
import io.quarkus.hibernate.reactive.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class CategoryEntityRepository implements PanacheRepositoryBase<CategoryEntity, UUID> {}
