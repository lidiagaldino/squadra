package br.com.squadra.infra.time;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Produces;
import java.time.Clock;

@ApplicationScoped
public class UtcClockProducer {

  @Produces
  @ApplicationScoped
  public Clock utcClock() {
    return Clock.systemUTC();
  }
}
