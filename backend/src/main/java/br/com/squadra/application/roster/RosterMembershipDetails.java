package br.com.squadra.application.roster;

import br.com.squadra.domain.roster.TeamRosterMembership;

public record RosterMembershipDetails(TeamRosterMembership membership, String athleteName) {}
