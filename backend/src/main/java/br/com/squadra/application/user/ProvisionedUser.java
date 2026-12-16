package br.com.squadra.application.user;

import br.com.squadra.domain.user.User;

public record ProvisionedUser(User user, boolean created) {}
