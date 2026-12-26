package br.com.squadra.application.invitation.query.model;

import java.util.List;

public record InvitationPage<T>(List<T> items, String nextCursor) {

  public InvitationPage {
    items = List.copyOf(items);
  }
}
