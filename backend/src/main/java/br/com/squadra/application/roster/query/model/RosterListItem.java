package br.com.squadra.application.roster.query.model;

import br.com.squadra.domain.roster.TeamRosterMembership;

public record RosterListItem(
    TeamRosterMembership membership, String athleteName, String canonicalName) {}
