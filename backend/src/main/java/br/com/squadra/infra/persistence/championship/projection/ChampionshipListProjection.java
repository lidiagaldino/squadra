package br.com.squadra.infra.persistence.championship.projection;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record ChampionshipListProjection(
    UUID id,
    String name,
    LocalDate startDate,
    LocalDate endDate,
    String location,
    String status,
    boolean published,
    String membershipRole,
    Instant createdAt) {}
