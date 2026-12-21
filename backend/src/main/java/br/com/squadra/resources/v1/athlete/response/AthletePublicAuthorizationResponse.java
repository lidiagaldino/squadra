package br.com.squadra.resources.v1.athlete.response;

import java.util.UUID;

public record AthletePublicAuthorizationResponse(
    UUID athleteId, boolean authorized, long version) {}
