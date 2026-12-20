package br.com.squadra;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.quarkus.test.common.QuarkusTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import io.quarkus.test.oidc.server.OidcWiremockTestResource;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import io.smallrye.jwt.build.Jwt;
import io.vertx.mutiny.pgclient.PgPool;
import io.vertx.mutiny.sqlclient.Tuple;
import jakarta.inject.Inject;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;

@QuarkusTest
@TestProfile(CategoryTestProfile.class)
@QuarkusTestResource(OidcWiremockTestResource.class)
class ChampionshipRosterResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";

  @Inject PgPool pool;

  @Test
  void rosterLifecycleRetainsHistoryAndFeedsCurrentAthleteAssociations() {
    Organizer owner = provision("roster-lifecycle-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID otherCategory = createCategory(owner.token(), championship, "Sub 18");
    UUID firstTeam = createTeam(owner.token(), championship, category, "Águias");
    UUID secondTeam = createTeam(owner.token(), championship, category, "Estrelas");
    UUID otherCategoryTeam = createTeam(owner.token(), championship, otherCategory, "Águias");
    UUID athlete = createAthlete(owner.token(), championship, "Ana_100% Souza");

    Response first = add(owner.token(), championship, category, firstTeam, athlete, 99, "Entrada");
    first
        .then()
        .statusCode(201)
        .header("ETag", "\"0\"")
        .body("shirtNumber", org.hamcrest.Matchers.equalTo(99))
        .body("removedAt", org.hamcrest.Matchers.nullValue());
    UUID initialMembership = UUID.fromString(first.jsonPath().getString("membershipId"));

    getAthlete(owner.token(), championship, athlete)
        .then()
        .statusCode(200)
        .body("publicRosterAuthorized", org.hamcrest.Matchers.equalTo(false))
        .body("currentAssociations.size()", org.hamcrest.Matchers.equalTo(1))
        .body("currentAssociations[0].teamId", org.hamcrest.Matchers.equalTo(firstTeam.toString()))
        .body("currentAssociations[0].shirtNumber", org.hamcrest.Matchers.equalTo(99));
    given()
        .auth()
        .oauth2(owner.token())
        .get("/api/v1/championships/" + championship + "/athletes")
        .then()
        .statusCode(200)
        .body("items[0].currentAssociations.size()", org.hamcrest.Matchers.equalTo(1));
    Response otherCategoryMembershipResponse =
        add(
            owner.token(),
            championship,
            otherCategory,
            otherCategoryTeam,
            athlete,
            null,
            "Outra categoria");
    otherCategoryMembershipResponse.then().statusCode(201);
    UUID otherCategoryMembership =
        UUID.fromString(otherCategoryMembershipResponse.jsonPath().getString("membershipId"));
    assertProblem(
        add(owner.token(), championship, category, secondTeam, athlete, null, "Segundo time"), 409);

    Response listed = roster(owner.token(), championship, category, firstTeam, "");
    listed
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1))
        .body("items[0].athleteId", org.hamcrest.Matchers.equalTo(athlete.toString()))
        .body("items[0].fullName", org.hamcrest.Matchers.equalTo("Ana_100% Souza"));
    roster(owner.token(), championship, category, firstTeam, "?q=%")
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1));
    roster(owner.token(), championship, category, firstTeam, "?q=literal-no-match")
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(0));

    Response shirtZero =
        updateRoster(
            owner.token(),
            championship,
            category,
            firstTeam,
            initialMembership,
            "\"0\"",
            Map.of("shirtNumber", 0, "justification", "Número atribuído"));
    shirtZero
        .then()
        .statusCode(200)
        .header("ETag", "\"1\"")
        .body("version", org.hamcrest.Matchers.equalTo(1));
    Response otherShirtZero =
        updateRoster(
            owner.token(),
            championship,
            otherCategory,
            otherCategoryTeam,
            otherCategoryMembership,
            "\"0\"",
            Map.of("shirtNumber", 0, "justification", "Número atribuído"));
    otherShirtZero.then().statusCode(200).header("ETag", "\"1\"");
    Response otherShirtCleared =
        updateRoster(
            owner.token(),
            championship,
            otherCategory,
            otherCategoryTeam,
            otherCategoryMembership,
            otherShirtZero.getHeader("ETag"),
            nullShirtPatch("Número removido"));
    otherShirtCleared
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("shirtNumber", org.hamcrest.Matchers.nullValue());
    long updatesBeforeNoOp = auditCount(championship, "ROSTER_MEMBERSHIP_UPDATED");
    updateRoster(
            owner.token(),
            championship,
            otherCategory,
            otherCategoryTeam,
            otherCategoryMembership,
            otherShirtCleared.getHeader("ETag"),
            nullShirtPatch())
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"");
    assertEquals(updatesBeforeNoOp, auditCount(championship, "ROSTER_MEMBERSHIP_UPDATED"));
    assertProblem(
        updateRoster(
            owner.token(),
            championship,
            otherCategory,
            otherCategoryTeam,
            otherCategoryMembership,
            null,
            Map.of("shirtNumber", 1)),
        428);
    assertProblem(
        updateRoster(
            owner.token(),
            championship,
            otherCategory,
            otherCategoryTeam,
            otherCategoryMembership,
            "W/\"2\"",
            Map.of("shirtNumber", 1)),
        400);
    assertProblem(
        updateRoster(
            owner.token(),
            championship,
            otherCategory,
            otherCategoryTeam,
            otherCategoryMembership,
            "\"1\"",
            Map.of("shirtNumber", 1)),
        412);

    Response removed =
        removeRoster(
            owner.token(),
            championship,
            category,
            firstTeam,
            initialMembership,
            shirtZero.getHeader("ETag"),
            "Saída do elenco");
    removed
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("removedAt", org.hamcrest.Matchers.notNullValue())
        .body("shirtNumber", org.hamcrest.Matchers.equalTo(0));
    roster(owner.token(), championship, category, firstTeam, "")
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(0));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE id=$1 AND removed_at IS NOT NULL AND shirt_number=0",
            Tuple.of(initialMembership)));

    Response reassociated =
        add(owner.token(), championship, category, firstTeam, athlete, null, "Retorno ao elenco");
    reassociated.then().statusCode(201);
    UUID newMembership = UUID.fromString(reassociated.jsonPath().getString("membershipId"));
    assertNotEquals(initialMembership, newMembership);
    assertEquals(
        3L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE championship_id=$1 AND athlete_id=$2",
            Tuple.of(championship, athlete)));
    assertProblem(
        removeAthlete(owner.token(), championship, athlete, "\"0\"", "Remover atleta"), 409);
    assertProblem(
        removeTeam(owner.token(), championship, category, firstTeam, "\"0\"", "Remover equipe"),
        409);

    getRosterMembership(owner.token(), championship, category, firstTeam, initialMembership)
        .then()
        .statusCode(200)
        .body("fullName", org.hamcrest.Matchers.equalTo("Ana_100% Souza"))
        .body("removedAt", org.hamcrest.Matchers.notNullValue())
        .body("version", org.hamcrest.Matchers.equalTo(2));
    assertEquals(3L, auditCount(championship, "ROSTER_MEMBERSHIP_ADDED"));
    assertEquals(1L, auditCount(championship, "ROSTER_MEMBERSHIP_REMOVED"));
  }

  @Test
  void transfersAreAtomicAndAuditFailuresRollBackRosterState() {
    Organizer owner = provision("roster-transfer-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID source = createTeam(owner.token(), championship, category, "Origem");
    UUID destination = createTeam(owner.token(), championship, category, "Destino");
    UUID firstAthlete = createAthlete(owner.token(), championship, "Atleta origem");
    UUID secondAthlete = createAthlete(owner.token(), championship, "Atleta destino");
    Response sourceMembership =
        add(owner.token(), championship, category, source, firstAthlete, 7, "Entrada");
    add(owner.token(), championship, category, destination, secondAthlete, 7, "Número ocupado")
        .then()
        .statusCode(201);
    UUID sourceMembershipId =
        UUID.fromString(sourceMembership.jsonPath().getString("membershipId"));

    assertProblem(
        transfer(
            owner.token(),
            championship,
            category,
            source,
            sourceMembershipId,
            "\"0\"",
            destination,
            7,
            "Transferência conflitante"),
        409);
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE id=$1 AND removed_at IS NULL AND team_id=$2",
            Tuple.of(sourceMembershipId, source)));
    assertEquals(0L, auditCount(championship, "ROSTER_MEMBERSHIP_TRANSFERRED"));

    rejectAuditAction("ROSTER_MEMBERSHIP_TRANSFERRED");
    try {
      assertProblem(
          transfer(
              owner.token(),
              championship,
              category,
              source,
              sourceMembershipId,
              "\"0\"",
              destination,
              null,
              "Transferência revertida"),
          500);
    } finally {
      removeAuditRejector();
    }
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE id=$1 AND removed_at IS NULL AND team_id=$2",
            Tuple.of(sourceMembershipId, source)));
    assertEquals(0L, auditCount(championship, "ROSTER_MEMBERSHIP_TRANSFERRED"));

    Response transferred =
        transfer(
            owner.token(),
            championship,
            category,
            source,
            sourceMembershipId,
            "\"0\"",
            destination,
            null,
            "Transferência autorizada");
    transferred
        .then()
        .statusCode(201)
        .header("ETag", "\"0\"")
        .body("teamId", org.hamcrest.Matchers.equalTo(destination.toString()));
    UUID destinationMembership = UUID.fromString(transferred.jsonPath().getString("membershipId"));
    assertNotEquals(sourceMembershipId, destinationMembership);
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE id=$1 AND removed_at IS NOT NULL",
            Tuple.of(sourceMembershipId)));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE id=$1 AND removed_at IS NULL",
            Tuple.of(destinationMembership)));
    assertEquals(1L, auditCount(championship, "ROSTER_MEMBERSHIP_TRANSFERRED"));
  }

  @Test
  void persistedManageAthletesPermissionIsScopedAndRevocationAppliesImmediately() {
    Organizer owner = provision("roster-auth-owner");
    Organizer athleteManager = provision("roster-auth-manager");
    Organizer reader = provision("roster-auth-reader");
    Organizer teamManager = provision("roster-auth-team-manager");
    Organizer categoryManager = provision("roster-auth-category-manager");
    Organizer championshipEditor = provision("roster-auth-championship-editor");
    Organizer outsider = provision("roster-auth-outsider");
    UUID championship = createChampionship(owner.token());
    UUID otherChampionship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID team = createTeam(owner.token(), championship, category, "Equipe");
    UUID athlete = createAthlete(owner.token(), championship, "Atleta autorizada");
    addMember(championship, athleteManager.userId());
    addMember(championship, reader.userId());
    addMember(championship, teamManager.userId());
    addMember(championship, categoryManager.userId());
    addMember(championship, championshipEditor.userId());
    grant(owner.token(), championship, athleteManager.userId(), "MANAGE_ATHLETES");
    grant(owner.token(), championship, teamManager.userId(), "MANAGE_TEAMS");
    grant(owner.token(), championship, categoryManager.userId(), "MANAGE_CATEGORIES");
    grant(owner.token(), championship, championshipEditor.userId(), "EDIT_CHAMPIONSHIP");

    assertProblem(given().get(rosterPath(championship, category, team)), 401);
    assertProblem(roster(outsider.token(), championship, category, team, ""), 404);
    assertProblem(
        add(owner.token(), otherChampionship, category, team, athlete, null, "Escopo inválido"),
        404);
    assertProblem(
        add(reader.token(), championship, category, team, athlete, null, "Read-only attempt"), 403);
    assertProblem(
        add(teamManager.token(), championship, category, team, athlete, null, "Wrong permission"),
        403);
    assertProblem(
        add(
            categoryManager.token(),
            championship,
            category,
            team,
            athlete,
            null,
            "Wrong permission"),
        403);
    assertProblem(
        add(
            championshipEditor.token(),
            championship,
            category,
            team,
            athlete,
            null,
            "Wrong permission"),
        403);
    Response created =
        add(athleteManager.token(), championship, category, team, athlete, null, "Allowed");
    created.then().statusCode(201);
    UUID membership = UUID.fromString(created.jsonPath().getString("membershipId"));
    assertProblem(
        updateRoster(
            outsider.token(),
            championship,
            category,
            team,
            membership,
            "bad",
            Map.of("shirtNumber", 2)),
        404);
    assertProblem(
        updateRoster(
            reader.token(),
            championship,
            category,
            team,
            membership,
            "bad",
            Map.of("shirtNumber", 2)),
        403);

    updatePermissions(
            owner.token(),
            championship,
            athleteManager.userId(),
            "\"1\"",
            List.of(),
            "Revogar gestão do elenco")
        .then()
        .statusCode(200);
    assertProblem(
        updateRoster(
            athleteManager.token(),
            championship,
            category,
            team,
            membership,
            "\"0\"",
            Map.of("shirtNumber", 2, "justification", "Após revogação")),
        403);
    assertProblem(roster(owner.token(), otherChampionship, category, team, ""), 404);
    getRosterMembership(reader.token(), championship, category, team, membership)
        .then()
        .statusCode(200);
  }

  @Test
  void createAndAddRequiresExplicitHomonymConfirmationAndKeepsOneRegistrationPerRequest() {
    Organizer owner = provision("roster-create-athlete-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID team = createTeam(owner.token(), championship, category, "Equipe");
    UUID existing = createAthlete(owner.token(), championship, "Joana Silva");

    Response duplicate =
        createAndAdd(
            owner.token(), championship, category, team, "JOANA   SILVA", false, null, "Cadastro");
    duplicate
        .then()
        .statusCode(409)
        .body("code", org.hamcrest.Matchers.equalTo("POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION"))
        .body("candidates.size()", org.hamcrest.Matchers.equalTo(1))
        .body("candidates[0].id", org.hamcrest.Matchers.equalTo(existing.toString()));
    assertEquals(1L, athleteCount(championship));
    assertEquals(
        0L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE championship_id=$1",
            Tuple.of(championship)));

    Response confirmed =
        createAndAdd(
            owner.token(),
            championship,
            category,
            team,
            "JOANA   SILVA",
            true,
            0,
            "Homônima legítima");
    confirmed.then().statusCode(201).body("shirtNumber", org.hamcrest.Matchers.equalTo(0));
    assertEquals(2L, athleteCount(championship));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE championship_id=$1 AND removed_at IS NULL",
            Tuple.of(championship)));
    assertEquals(2L, auditCount(championship, "ATHLETE_CREATED"));
  }

  @Test
  void concurrentAssociationsAndShirtAssignmentsAreConstrainedByPostgres() {
    Organizer owner = provision("roster-concurrency-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID firstTeam = createTeam(owner.token(), championship, category, "Equipe A");
    UUID secondTeam = createTeam(owner.token(), championship, category, "Equipe B");
    UUID sameAthlete = createAthlete(owner.token(), championship, "Atleta concorrente");

    CompletableFuture<Response> associationA =
        CompletableFuture.supplyAsync(() ->
            add(owner.token(), championship, category, firstTeam, sameAthlete, null, "Corrida A"));
    CompletableFuture<Response> associationB =
        CompletableFuture.supplyAsync(() ->
            add(owner.token(), championship, category, secondTeam, sameAthlete, null, "Corrida B"));
    Response first = associationA.join();
    Response second = associationB.join();
    assertTrue(Set.of(first.statusCode(), second.statusCode()).equals(Set.of(201, 409)));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE championship_id=$1 AND athlete_id=$2 AND category_id=$3 AND removed_at IS NULL",
            Tuple.of(championship, sameAthlete, category)));

    UUID numberedA = createAthlete(owner.token(), championship, "Atleta número A");
    UUID numberedB = createAthlete(owner.token(), championship, "Atleta número B");
    CompletableFuture<Response> shirtA =
        CompletableFuture.supplyAsync(
            () -> add(owner.token(), championship, category, firstTeam, numberedA, 42, "Número A"));
    CompletableFuture<Response> shirtB =
        CompletableFuture.supplyAsync(
            () -> add(owner.token(), championship, category, firstTeam, numberedB, 42, "Número B"));
    Response numberedFirst = shirtA.join();
    Response numberedSecond = shirtB.join();
    assertTrue(
        Set.of(numberedFirst.statusCode(), numberedSecond.statusCode()).equals(Set.of(201, 409)));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE team_id=$1 AND shirt_number=42 AND removed_at IS NULL",
            Tuple.of(firstTeam)));
    Response successfulNumberAssignment =
        numberedFirst.statusCode() == 201 ? numberedFirst : numberedSecond;
    Response rejectedNumberAssignment =
        numberedFirst.statusCode() == 409 ? numberedFirst : numberedSecond;
    UUID successfulAthlete =
        UUID.fromString(successfulNumberAssignment.jsonPath().getString("athleteId"));
    UUID rejectedAthlete = numberedFirst.statusCode() == 409 ? numberedA : numberedB;
    UUID successfulMembership =
        UUID.fromString(successfulNumberAssignment.jsonPath().getString("membershipId"));
    assertEquals(409, rejectedNumberAssignment.statusCode());
    removeRoster(
            owner.token(),
            championship,
            category,
            firstTeam,
            successfulMembership,
            "\"0\"",
            "Número liberado")
        .then()
        .statusCode(200);
    add(owner.token(), championship, category, firstTeam, rejectedAthlete, 42, "Número reutilizado")
        .then()
        .statusCode(201);
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE team_id=$1 AND shirt_number=42 AND removed_at IS NULL",
            Tuple.of(firstTeam)));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE team_id=$1 AND athlete_id=$2 AND shirt_number=42 AND removed_at IS NOT NULL",
            Tuple.of(firstTeam, successfulAthlete)));

    UUID noNumberA = createAthlete(owner.token(), championship, "Atleta sem número A");
    UUID noNumberB = createAthlete(owner.token(), championship, "Atleta sem número B");
    add(owner.token(), championship, category, secondTeam, noNumberA, null, "Sem número A")
        .then()
        .statusCode(201);
    add(owner.token(), championship, category, secondTeam, noNumberB, null, "Sem número B")
        .then()
        .statusCode(201);
    assertProblem(
        add(
            owner.token(),
            championship,
            category,
            secondTeam,
            createAthlete(owner.token(), championship, "Número fora do limite"),
            100,
            "Inválido"),
        400);
  }

  @Test
  void rosterPaginationIsStableBoundedAndCursorIsBoundToTheSearch() {
    Organizer owner = provision("roster-pagination-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID team = createTeam(owner.token(), championship, category, "Equipe");
    for (int index = 0; index < 23; index++) {
      UUID athlete =
          createAthlete(owner.token(), championship, String.format("Atleta %02d", index));
      add(owner.token(), championship, category, team, athlete, null, "Entrada")
          .then()
          .statusCode(201);
    }

    Response firstPage = roster(owner.token(), championship, category, team, "");
    firstPage.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(20));
    String cursor = firstPage.jsonPath().getString("nextCursor");
    Response secondPage = roster(owner.token(), championship, category, team, "?cursor=" + cursor);
    secondPage.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(3));
    var ids =
        new java.util.ArrayList<String>(
            firstPage.jsonPath().getList("items.membershipId", String.class));
    ids.addAll(secondPage.jsonPath().getList("items.membershipId", String.class));
    assertEquals(23, ids.size());
    assertEquals(23, ids.stream().distinct().count());
    assertProblem(roster(owner.token(), championship, category, team, "?cursor=invalid"), 400);
    assertProblem(
        roster(owner.token(), championship, category, team, "?cursor=" + cursor + "&q=Atleta"),
        400);
    assertProblem(roster(owner.token(), championship, category, team, "?limit=101"), 400);
  }

  @Test
  void concurrentUpdatesTransfersAndRemovalCannotLeaveMultipleActiveMemberships() {
    Organizer owner = provision("roster-mutation-removal-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID source = createTeam(owner.token(), championship, category, "Origem");
    UUID destination = createTeam(owner.token(), championship, category, "Destino");
    UUID firstAthlete = createAthlete(owner.token(), championship, "Atleta edição e remoção");
    Response firstAdded =
        add(owner.token(), championship, category, source, firstAthlete, null, "Entrada");
    UUID firstMembership = UUID.fromString(firstAdded.jsonPath().getString("membershipId"));

    CompletableFuture<Response> update =
        CompletableFuture.supplyAsync(() ->
            updateRoster(
                owner.token(),
                championship,
                category,
                source,
                firstMembership,
                "\"0\"",
                Map.of("shirtNumber", 5, "justification", "Atualização concorrente")));
    CompletableFuture<Response> remove =
        CompletableFuture.supplyAsync(() ->
            removeRoster(
                owner.token(),
                championship,
                category,
                source,
                firstMembership,
                "\"0\"",
                "Remoção concorrente"));
    Response updateResponse = update.join();
    Response removeResponse = remove.join();
    assertTrue(
        (updateResponse.statusCode() == 200 && removeResponse.statusCode() == 412)
            || (updateResponse.statusCode() == 412 && removeResponse.statusCode() == 200));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE id=$1 AND version=1",
            Tuple.of(firstMembership)));

    UUID secondAthlete =
        createAthlete(owner.token(), championship, "Atleta transferência e remoção");
    Response secondAdded =
        add(owner.token(), championship, category, source, secondAthlete, null, "Entrada");
    UUID secondMembership = UUID.fromString(secondAdded.jsonPath().getString("membershipId"));
    CompletableFuture<Response> transfer =
        CompletableFuture.supplyAsync(() ->
            transfer(
                owner.token(),
                championship,
                category,
                source,
                secondMembership,
                "\"0\"",
                destination,
                null,
                "Transferência concorrente"));
    CompletableFuture<Response> removeBeforeTransfer =
        CompletableFuture.supplyAsync(() ->
            removeRoster(
                owner.token(),
                championship,
                category,
                source,
                secondMembership,
                "\"0\"",
                "Remoção concorrente"));
    Response transferResponse = transfer.join();
    Response removeResponse2 = removeBeforeTransfer.join();
    assertTrue(
        (transferResponse.statusCode() == 201 && removeResponse2.statusCode() == 412)
            || (transferResponse.statusCode() == 412 && removeResponse2.statusCode() == 200));
    assertEquals(
        transferResponse.statusCode() == 201 ? 1L : 0L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE championship_id=$1 AND athlete_id=$2 AND category_id=$3 AND removed_at IS NULL",
            Tuple.of(championship, secondAthlete, category)));
  }

  @Test
  void rosterAuditFailuresRollBackCreationAndRemoval() {
    Organizer owner = provision("roster-audit-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID team = createTeam(owner.token(), championship, category, "Equipe");
    UUID athlete = createAthlete(owner.token(), championship, "Atleta auditada");
    long athletesBeforeRejectedCreate = athleteCount(championship);
    long athleteAuditsBeforeRejectedCreate = auditCount(championship, "ATHLETE_CREATED");

    assertProblem(add(owner.token(), championship, category, team, athlete, null, " "), 400);
    assertProblem(
        add(owner.token(), championship, category, team, athlete, null, "x".repeat(501)), 400);
    assertEquals(
        0L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE athlete_id=$1", Tuple.of(athlete)));

    rejectAuditAction("ROSTER_MEMBERSHIP_ADDED");
    try {
      assertProblem(
          add(owner.token(), championship, category, team, athlete, null, "Entrada"), 500);
      assertProblem(
          createAndAdd(
              owner.token(),
              championship,
              category,
              team,
              "Novo cadastro revertido",
              false,
              null,
              "Cadastro e elenco"),
          500);
    } finally {
      removeAuditRejector();
    }
    assertEquals(
        0L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE athlete_id=$1", Tuple.of(athlete)));
    assertEquals(athletesBeforeRejectedCreate, athleteCount(championship));
    assertEquals(athleteAuditsBeforeRejectedCreate, auditCount(championship, "ATHLETE_CREATED"));
    assertEquals(0L, auditCount(championship, "ROSTER_MEMBERSHIP_ADDED"));

    Response created =
        add(owner.token(), championship, category, team, athlete, null, "x".repeat(500));
    created.then().statusCode(201);
    UUID membership = UUID.fromString(created.jsonPath().getString("membershipId"));
    rejectAuditAction("ROSTER_MEMBERSHIP_REMOVED");
    try {
      assertProblem(
          removeRoster(owner.token(), championship, category, team, membership, "\"0\"", "Saída"),
          500);
    } finally {
      removeAuditRejector();
    }
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM team_roster_memberships WHERE id=$1 AND removed_at IS NULL",
            Tuple.of(membership)));
    assertEquals(0L, auditCount(championship, "ROSTER_MEMBERSHIP_REMOVED"));
    assertTrue(
        !scalarString(
                "SELECT before_after::text FROM business_audit_events WHERE resource_id=$1",
                Tuple.of(membership))
            .contains("Atleta auditada"));
  }

  private Organizer provision(String subject) {
    String token = token(subject);
    Response response = given().auth().oauth2(token).post("/api/v1/me/provision");
    assertTrue(Set.of(200, 201).contains(response.statusCode()), response.asString());
    return new Organizer(token, UUID.fromString(response.jsonPath().getString("id")));
  }

  private UUID createChampionship(String token) {
    return UUID.fromString(
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("name", "Roster " + UUID.randomUUID()))
            .post("/api/v1/championships")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private UUID createCategory(String token, UUID championship, String name) {
    return UUID.fromString(
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("name", name, "justification", "Category setup"))
            .post("/api/v1/championships/" + championship + "/categories")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private UUID createTeam(String token, UUID championship, UUID category, String name) {
    return UUID.fromString(
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("name", name, "justification", "Team setup"))
            .post("/api/v1/championships/" + championship + "/categories/" + category + "/teams")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private UUID createAthlete(String token, UUID championship, String name) {
    return UUID.fromString(
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("fullName", name, "justification", "Athlete setup"))
            .post("/api/v1/championships/" + championship + "/athletes")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private Response add(
      String token,
      UUID championship,
      UUID category,
      UUID team,
      UUID athlete,
      Integer shirtNumber,
      String reason) {
    var body = new java.util.HashMap<String, Object>();
    body.put("athleteId", athlete.toString());
    body.put("shirtNumber", shirtNumber);
    body.put("justification", reason);
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .body(body)
        .post(rosterPath(championship, category, team));
  }

  private Response createAndAdd(
      String token,
      UUID championship,
      UUID category,
      UUID team,
      String fullName,
      boolean confirmed,
      Integer shirtNumber,
      String reason) {
    var body = new java.util.HashMap<String, Object>();
    body.put("fullName", fullName);
    body.put("confirmEquivalentName", confirmed);
    body.put("shirtNumber", shirtNumber);
    body.put("justification", reason);
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .body(body)
        .post(rosterPath(championship, category, team) + "/athletes");
  }

  private Response roster(String token, UUID championship, UUID category, UUID team, String query) {
    return given().auth().oauth2(token).get(rosterPath(championship, category, team) + query);
  }

  private Response getRosterMembership(
      String token, UUID championship, UUID category, UUID team, UUID membership) {
    return given()
        .auth()
        .oauth2(token)
        .get(rosterPath(championship, category, team) + "/" + membership);
  }

  private Response updateRoster(
      String token,
      UUID championship,
      UUID category,
      UUID team,
      UUID membership,
      String etag,
      Map<String, Object> body) {
    var request = given().auth().oauth2(token).contentType(ContentType.JSON).body(body);
    if (etag != null) request.header("If-Match", etag);
    return request.patch(rosterPath(championship, category, team) + "/" + membership);
  }

  private Map<String, Object> nullShirtPatch() {
    var body = new java.util.HashMap<String, Object>();
    body.put("shirtNumber", null);
    return body;
  }

  private Map<String, Object> nullShirtPatch(String reason) {
    var body = nullShirtPatch();
    body.put("justification", reason);
    return body;
  }

  private Response removeRoster(
      String token,
      UUID championship,
      UUID category,
      UUID team,
      UUID membership,
      String etag,
      String reason) {
    var request =
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("justification", reason));
    if (etag != null) request.header("If-Match", etag);
    return request.post(rosterPath(championship, category, team) + "/" + membership + "/removal");
  }

  private Response transfer(
      String token,
      UUID championship,
      UUID category,
      UUID sourceTeam,
      UUID membership,
      String etag,
      UUID destination,
      Integer shirtNumber,
      String reason) {
    var body = new java.util.HashMap<String, Object>();
    body.put("targetTeamId", destination.toString());
    body.put("shirtNumber", shirtNumber);
    body.put("justification", reason);
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .header("If-Match", etag)
        .body(body)
        .post(rosterPath(championship, category, sourceTeam) + "/" + membership + "/transfer");
  }

  private Response getAthlete(String token, UUID championship, UUID athlete) {
    return given()
        .auth()
        .oauth2(token)
        .get("/api/v1/championships/" + championship + "/athletes/" + athlete);
  }

  private Response removeAthlete(
      String token, UUID championship, UUID athlete, String etag, String reason) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .header("If-Match", etag)
        .body(Map.of("justification", reason))
        .post("/api/v1/championships/" + championship + "/athletes/" + athlete + "/removal");
  }

  private Response removeTeam(
      String token, UUID championship, UUID category, UUID team, String etag, String reason) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .header("If-Match", etag)
        .body(Map.of("justification", reason))
        .post(
            "/api/v1/championships/"
                + championship
                + "/categories/"
                + category
                + "/teams/"
                + team
                + "/removal");
  }

  private void addMember(UUID championship, UUID user) {
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) VALUES ($1,$2,'COLLABORATOR',now())")
        .execute(Tuple.of(championship, user))
        .await()
        .indefinitely();
  }

  private void grant(String token, UUID championship, UUID user, String permission) {
    given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .header("If-Match", "\"0\"")
        .body(Map.of("permissions", List.of(permission), "justification", "Grant " + permission))
        .put("/api/v1/championships/" + championship + "/members/" + user + "/permissions")
        .then()
        .statusCode(200);
  }

  private Response updatePermissions(
      String token, UUID championship, UUID user, String etag, List<String> values, String reason) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .header("If-Match", etag)
        .body(Map.of("permissions", values, "justification", reason))
        .put("/api/v1/championships/" + championship + "/members/" + user + "/permissions");
  }

  private String rosterPath(UUID championship, UUID category, UUID team) {
    return "/api/v1/championships/"
        + championship
        + "/categories/"
        + category
        + "/teams/"
        + team
        + "/roster";
  }

  private String token(String subject) {
    return Jwt.claims()
        .subject(subject)
        .issuer(ISSUER)
        .audience(Set.of(AUDIENCE))
        .expiresAt(Instant.now().plusSeconds(300))
        .sign();
  }

  private void rejectAuditAction(String action) {
    pool.query(
            "CREATE OR REPLACE FUNCTION test_reject_roster_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = TG_ARGV[0] THEN RAISE EXCEPTION 'forced audit failure'; END IF; RETURN NEW; END $$")
        .execute()
        .await()
        .indefinitely();
    pool.query(
            "CREATE TRIGGER test_reject_roster_audit BEFORE INSERT ON business_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_roster_audit('"
                + action
                + "')")
        .execute()
        .await()
        .indefinitely();
  }

  private void removeAuditRejector() {
    pool.query("DROP TRIGGER IF EXISTS test_reject_roster_audit ON business_audit_events")
        .execute()
        .await()
        .indefinitely();
    pool.query("DROP FUNCTION IF EXISTS test_reject_roster_audit()")
        .execute()
        .await()
        .indefinitely();
  }

  private void assertProblem(Response response, int status) {
    assertEquals(status, response.statusCode(), response.asString());
    assertTrue(response.contentType().contains("application/problem+json"));
  }

  private long auditCount(UUID championship, String action) {
    return count(
        "SELECT count(*) FROM business_audit_events WHERE championship_id=$1 AND action=$2",
        Tuple.of(championship, action));
  }

  private long athleteCount(UUID championship) {
    return count("SELECT count(*) FROM athletes WHERE championship_id=$1", Tuple.of(championship));
  }

  private long count(String sql, Tuple tuple) {
    return pool.preparedQuery(sql)
        .execute(tuple)
        .await()
        .indefinitely()
        .iterator()
        .next()
        .getLong(0);
  }

  private String scalarString(String sql, Tuple tuple) {
    return pool.preparedQuery(sql)
        .execute(tuple)
        .await()
        .indefinitely()
        .iterator()
        .next()
        .getString(0);
  }

  private record Organizer(String token, UUID userId) {}
}
