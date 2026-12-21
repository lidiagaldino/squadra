package br.com.squadra.application.user.port;

import br.com.squadra.application.user.model.AuthenticatedIdentity;

public interface CurrentIdentityProvider {

  AuthenticatedIdentity currentIdentity();
}
