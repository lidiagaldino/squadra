package br.com.squadra;

import io.quarkus.test.junit.QuarkusTestProfile;
import java.util.Map;

public class CategoryTestProfile implements QuarkusTestProfile {

  @Override
  public Map<String, String> getConfigOverrides() {
    return Map.of("quarkus.datasource.devservices.db-name", "squadra_category_test");
  }
}
