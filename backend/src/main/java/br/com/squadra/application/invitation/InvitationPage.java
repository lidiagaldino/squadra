package br.com.squadra.application.invitation;

import java.util.List;

public record InvitationPage<T>(List<T> items, String nextCursor) {

  public InvitationPage {
    items = List.copyOf(items);
  }
}
