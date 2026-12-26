package br.com.squadra.resources.v1.category.resource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.category.CategoryFailure;
import br.com.squadra.application.category.command.CategoryCommands;
import br.com.squadra.application.category.query.CategoryQueries;
import br.com.squadra.application.category.query.model.CategoryPage;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.InvalidMembershipPreconditionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.championship.MissingMembershipPreconditionException;
import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.category.InvalidCategoryException;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.core.MultivaluedHashMap;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriBuilder;
import jakarta.ws.rs.core.UriInfo;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.StaleStateException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ChampionshipCategoryResourceUnitTest {

  private final UUID championshipId = UUID.randomUUID();
  private final UUID categoryId = UUID.randomUUID();
  private final CategoryCommands commands = mock(CategoryCommands.class);
  private final CategoryQueries queries = mock(CategoryQueries.class);
  private final SecurityIdentity identity = mock(SecurityIdentity.class);
  private final ChampionshipCategoryResource resource =
      new ChampionshipCategoryResource(
          commands, queries, identity, new com.fasterxml.jackson.databind.ObjectMapper());

  @BeforeEach
  void setUp() {
    when(identity.isAnonymous()).thenReturn(false);
  }

  @Test
  void servesCategoryCrudResponsesAndUsesNoStoreAndEtags() {
    var category = category("Copa Nacional", 4);
    when(queries.list(championshipId, 20, null, null))
        .thenReturn(Uni.createFrom().item(new CategoryPage(List.of(category), null)));
    var queryParams = new MultivaluedHashMap<String, String>();
    UriInfo listUri = mock(UriInfo.class);
    when(listUri.getQueryParameters()).thenReturn(queryParams);
    Response listed =
        resource.list(championshipId.toString(), 20, null, null, listUri).await().indefinitely();
    assertEquals(200, listed.getStatus());
    assertEquals("no-store", listed.getHeaderString("Cache-Control"));

    when(queries.get(championshipId, categoryId)).thenReturn(Uni.createFrom().item(category));
    Response detail =
        resource.get(championshipId.toString(), categoryId.toString()).await().indefinitely();
    assertEquals(200, detail.getStatus());
    assertEquals("\"4\"", detail.getHeaderString("ETag"));

    UriInfo createUri = mock(UriInfo.class);
    UriBuilder uriBuilder = mock(UriBuilder.class);
    when(createUri.getAbsolutePathBuilder()).thenReturn(uriBuilder);
    when(uriBuilder.path(categoryId.toString())).thenReturn(uriBuilder);
    when(uriBuilder.build()).thenReturn(URI.create("http://localhost/categories/" + categoryId));
    when(commands.create(championshipId, "Copa Nacional", "Fundação"))
        .thenReturn(Uni.createFrom().item(category));
    Response created =
        resource
            .create(
                championshipId.toString(),
                "{\"name\":\"Copa Nacional\",\"justification\":\"Fundação\"}",
                createUri)
            .await()
            .indefinitely();
    assertEquals(201, created.getStatus());
    assertEquals("\"4\"", created.getHeaderString("ETag"));

    when(commands.update(
            eq(championshipId),
            eq(categoryId),
            argThat(precondition ->
                precondition != null
                    && precondition.state() == MembershipVersionPrecondition.State.PRESENT
                    && precondition.version() == 3),
            eq(true),
            eq("Copa Nacional"),
            eq("Correção")))
        .thenReturn(Uni.createFrom().item(category));
    Response updated =
        resource
            .update(
                championshipId.toString(),
                categoryId.toString(),
                "\"3\"",
                "{\"name\":\"Copa Nacional\",\"justification\":\"Correção\"}")
            .await()
            .indefinitely();
    assertEquals(200, updated.getStatus());

    when(commands.delete(
            eq(championshipId),
            eq(categoryId),
            argThat(precondition ->
                precondition != null
                    && precondition.state() == MembershipVersionPrecondition.State.PRESENT
                    && precondition.version() == 4),
            eq("Encerrada")))
        .thenReturn(Uni.createFrom().voidItem());
    Response removed =
        resource
            .remove(
                championshipId.toString(),
                categoryId.toString(),
                "\"4\"",
                "{\"justification\":\"Encerrada\"}")
            .await()
            .indefinitely();
    assertEquals(204, removed.getStatus());
  }

  @Test
  void rejectsAnonymousMalformedIdentifiersAndInvalidJson() {
    when(identity.isAnonymous()).thenReturn(true);
    assertEquals(
        401,
        resource
            .list(championshipId.toString(), null, null, null, mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    when(identity.isAnonymous()).thenReturn(false);
    assertEquals(
        404, resource.get("not-a-uuid", categoryId.toString()).await().indefinitely().getStatus());
    assertEquals(
        400,
        resource
            .create(championshipId.toString(), "{", mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .create(championshipId.toString(), "{\"name\":12}", mock(UriInfo.class))
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .update(championshipId.toString(), categoryId.toString(), null, "{\"name\":null}")
            .await()
            .indefinitely()
            .getStatus());
    assertEquals(
        400,
        resource
            .remove(championshipId.toString(), categoryId.toString(), null, "{\"unexpected\":true}")
            .await()
            .indefinitely()
            .getStatus());
  }

  @Test
  void mapsAuthorizationPreconditionBusinessAndUnexpectedFailuresToProblemDetails() {
    assertStatus(new LocalIdentityNotProvisionedException(), 404);
    assertStatus(new ChampionshipNotFoundException(), 404);
    assertStatus(new CategoryFailure(CategoryFailure.Code.NOT_FOUND), 404);
    assertStatus(new InsufficientChampionshipPermissionException(), 403);
    assertStatus(new MissingMembershipPreconditionException(), 428);
    assertStatus(new InvalidMembershipPreconditionException(), 400);
    assertStatus(new CategoryFailure(CategoryFailure.Code.VERSION_STALE), 412);
    assertStatus(new jakarta.persistence.OptimisticLockException("stale"), 412);
    assertStatus(new IllegalStateException("outer", new StaleStateException("stale")), 412);
    assertStatus(new CategoryFailure(CategoryFailure.Code.NAME_ALREADY_EXISTS), 409);
    assertStatus(new CategoryFailure(CategoryFailure.Code.HAS_DEPENDENCIES), 409);
    assertStatus(new InvalidCategoryException(), 422);
    assertStatus(new CategoryFailure(CategoryFailure.Code.INVALID_JUSTIFICATION), 422);
    assertStatus(new CategoryFailure(CategoryFailure.Code.INVALID_PAGE_SIZE), 400);
    assertStatus(new IllegalArgumentException("bad"), 400);
    assertStatus(new IllegalStateException("unexpected"), 500);
  }

  private void assertStatus(Throwable failure, int expectedStatus) {
    when(queries.get(championshipId, categoryId)).thenReturn(Uni.createFrom().failure(failure));
    var response =
        resource.get(championshipId.toString(), categoryId.toString()).await().indefinitely();
    assertEquals(expectedStatus, response.getStatus());
    if (expectedStatus >= 400)
      assertEquals("application/problem+json", response.getMediaType().toString());
  }

  private Category category(String name, long version) {
    return new Category(
        categoryId,
        championshipId,
        name,
        name.toLowerCase(java.util.Locale.ROOT),
        Instant.parse("2026-12-18T12:00:00Z"),
        Instant.parse("2026-12-18T12:00:00Z"),
        version);
  }
}
