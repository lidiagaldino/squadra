package br.com.squadra.resources.v1.member.request;

import br.com.squadra.application.championship.InvalidMembershipChangeException;
import br.com.squadra.domain.championship.MembershipPermission;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.EnumSet;
import java.util.Iterator;
import java.util.Set;

public record ChampionshipMemberChangeRequest(
    Set<MembershipPermission> permissions, String justification) {

  private static final Set<String> PERMISSION_FIELDS = Set.of("permissions", "justification");
  private static final Set<String> REMOVAL_FIELDS = Set.of("justification");

  public ChampionshipMemberChangeRequest {
    permissions = permissions == null ? null : Set.copyOf(permissions);
  }

  public static ChampionshipMemberChangeRequest parsePermissions(JsonNode body) {
    requireObjectWithFields(body, PERMISSION_FIELDS);
    JsonNode values = body.get("permissions");
    if (values == null || !values.isArray()) {
      throw new InvalidMembershipChangeException();
    }
    EnumSet<MembershipPermission> permissions = EnumSet.noneOf(MembershipPermission.class);
    for (JsonNode value : values) {
      if (!value.isTextual()) throw new InvalidMembershipChangeException();
      final MembershipPermission permission;
      try {
        permission = MembershipPermission.valueOf(value.textValue());
      } catch (IllegalArgumentException exception) {
        throw new InvalidMembershipChangeException();
      }
      if (!permissions.add(permission)) throw new InvalidMembershipChangeException();
    }
    return new ChampionshipMemberChangeRequest(permissions, optionalText(body, "justification"));
  }

  public static ChampionshipMemberChangeRequest parseRemoval(JsonNode body) {
    requireObjectWithFields(body, REMOVAL_FIELDS);
    return new ChampionshipMemberChangeRequest(null, optionalText(body, "justification"));
  }

  private static String optionalText(JsonNode body, String name) {
    JsonNode value = body.get(name);
    if (value == null || value.isNull()) return null;
    if (!value.isTextual()) throw new InvalidMembershipChangeException();
    return value.textValue();
  }

  private static void requireObjectWithFields(JsonNode body, Set<String> allowed) {
    if (body == null || !body.isObject())
      throw new IllegalArgumentException("body must be an object");
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!allowed.contains(fields.next())) {
        throw new IllegalArgumentException("request contains unsupported fields");
      }
    }
  }
}
