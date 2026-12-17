package br.com.squadra;

import io.quarkus.test.junit.QuarkusTestProfile;
import java.util.Map;

public class InvitationTestProfile implements QuarkusTestProfile {

  @Override
  public Map<String, String> getConfigOverrides() {
    return Map.of("quarkus.datasource.devservices.db-name", "squadra_invitation_test");
  }
}
