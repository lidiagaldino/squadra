package br.com.squadra.application.roster.query.model;

import java.util.UUID;

public record CurrentAthleteAssociation(
    UUID categoryId, String categoryName, UUID teamId, String teamName, Integer shirtNumber) {}
