package br.com.squadra.application.user.model;

import br.com.squadra.domain.user.User;

public record ProvisionedUser(User user, boolean created) {}
