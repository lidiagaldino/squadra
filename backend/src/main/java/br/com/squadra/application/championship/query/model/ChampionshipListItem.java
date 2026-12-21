package br.com.squadra.application.championship.query.model;

import br.com.squadra.domain.championship.ChampionshipStatus;
import br.com.squadra.domain.championship.MembershipRole;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record ChampionshipListItem(
    UUID id,
    String name,
    LocalDate startDate,
    LocalDate endDate,
    String location,
    ChampionshipStatus status,
    boolean published,
    MembershipRole membershipRole,
    Instant createdAt) {}
