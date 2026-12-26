package br.com.squadra;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchRule;
import org.junit.jupiter.api.Test;

class LayerArchitectureTest {

  private final JavaClasses productionClasses =
      new ClassFileImporter()
          .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
          .importPackages("br.com.squadra");

  @Test
  void resourcesDoNotDependOnInfrastructure() {
    ArchRule rule =
        noClasses()
            .that()
            .resideInAPackage("..resources..")
            .should()
            .dependOnClassesThat()
            .resideInAPackage("..infra..");

    rule.check(productionClasses);
  }

  @Test
  void infrastructureDoesNotDependOnResources() {
    noClasses()
        .that()
        .resideInAPackage("..infra..")
        .should()
        .dependOnClassesThat()
        .resideInAPackage("..resources..")
        .check(productionClasses);
  }

  @Test
  void applicationDoesNotDependOnInfrastructureOrResources() {
    ArchRule rule =
        noClasses()
            .that()
            .resideInAPackage("..application..")
            .should()
            .dependOnClassesThat()
            .resideInAnyPackage("..infra..", "..resources..");

    rule.check(productionClasses);
  }

  @Test
  void domainDoesNotDependOnFrameworksOrInfrastructure() {
    ArchRule rule =
        noClasses()
            .that()
            .resideInAPackage("..domain..")
            .should()
            .dependOnClassesThat()
            .resideInAnyPackage(
                "..application..",
                "..infra..",
                "..resources..",
                "io.quarkus..",
                "io.smallrye..",
                "io.vertx..",
                "jakarta..",
                "org.hibernate..",
                "com.fasterxml.jackson..")
            .allowEmptyShould(true);

    rule.check(productionClasses);
  }

  @Test
  void persistenceEntitiesDoNotLeakOutsideInfrastructure() {
    noClasses()
        .that()
        .resideOutsideOfPackage("..infra.persistence..")
        .should()
        .dependOnClassesThat()
        .resideInAPackage("..infra.persistence..entity..")
        .check(productionClasses);
  }

  @Test
  void requestAndResponseContractsDoNotExposePersistenceEntities() {
    noClasses()
        .that()
        .resideInAnyPackage("..resources..request..", "..resources..response..")
        .should()
        .dependOnClassesThat()
        .resideInAPackage("..infra.persistence..entity..")
        .check(productionClasses);
  }
}
