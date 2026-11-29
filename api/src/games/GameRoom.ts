/**
 * Durable Object fuer Spielraeume (Platzhalter fuer das Erstgeruest; wird im
 * Spielraum-Schritt vollstaendig aus server/gameRooms.js + storyEngine portiert).
 */

import type { Env } from "../types";

export class GameRoom {
  private readonly state: DurableObjectState;
  private readonly env: Env;

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(_request: Request): Promise<Response> {
    return Response.json({ error: "Not implemented yet" }, { status: 501 });
  }

  async alarm(): Promise<void> {
    await this.state.storage.deleteAll();
  }
}
