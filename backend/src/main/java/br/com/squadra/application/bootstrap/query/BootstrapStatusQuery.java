package br.com.squadra.application.bootstrap.query;

import br.com.squadra.application.bootstrap.query.model.BootstrapStatus;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;

@ApplicationScoped
public class BootstrapStatusQuery {

  public Uni<BootstrapStatus> execute() {
    return Uni.createFrom().item(new BootstrapStatus("squadra-api", "UP"));
  }
}
