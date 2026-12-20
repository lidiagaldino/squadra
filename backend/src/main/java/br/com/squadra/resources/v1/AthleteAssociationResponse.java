package br.com.squadra.resources.v1;

import java.util.UUID;

public record AthleteAssociationResponse(
    UUID categoryId, String categoryName, UUID teamId, String teamName, Integer shirtNumber) {}
