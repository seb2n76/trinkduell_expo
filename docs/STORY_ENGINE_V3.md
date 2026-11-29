# Story-Engine v3 — Erzählgraph (Schema-Referenz)

Laufzeit: [`server/games/storyGraph.js`](../server/games/storyGraph.js) ·
Tests: [`tests/storyGraph.test.js`](../tests/storyGraph.test.js)

Eine Story im Format `"format": "graph"` wird beim Serverstart von
`validateGraph()` geprüft. **Strukturfehler → Story wird nicht geladen.**
Textlängen sind beim Laden nur Warnungen; der Content-Test prüft sie mit
`{ strictText: true }` als Pflicht.

## Die drei Gesetze

1. **Immer 10 Runden.** Akt I = Runde 1–3, Akt II = 4–7, Akt III = 8–10.
   Jeder Ast zeigt auf einen Knoten der Runde *N+1*. Nur Runde-10-Äste zeigen auf
   `EVALUATE_ENDING`. Variablen beenden das Spiel nie — sie schalten Optionen
   und Äste frei und entscheiden das Ende.
2. **Ein Ast pro Runde.** Die Äste werden von oben nach unten geprüft, der
   erste passende gewinnt, der letzte ist immer `fallback`. Die Reihenfolge
   *ist* die resolutionRule (Sabotage-Ast nach oben = „Sabotage schlägt Mehrheit").
3. **Rundenbudget.** Ast + Trink-Hook einer Runde teilen sich:

   | Variable | pro Runde | Wertebereich |
   |---|---|---|
   | `panik` | −15 … +20 | 0–100 |
   | `hinweise` | −1 … +1 | 0–10 |
   | `misstrauen` | −15 … +20 | 0–100 |

   Ein einzelnes Delta außerhalb des Budgets ist ein Validierungsfehler.

## Story

```jsonc
{
  "id": "murder_express",
  "format": "graph",
  "title": "…", "subtitle": "…", "genre": "…", "durationMinutes": 60,
  "minPlayers": 4, "maxPlayers": 8,
  "themeColor": "#…", "accentColor": "#…", "icon": "train", "tagline": "…", "description": "…",
  "jokersPerPlayer": 2,                 // optional, Standard 2
  "variables": { "panik": 10 },         // optional, Startwerte
  "variableBounds": { "panik": [0, 100] }, // optional
  "roles": [RoleDefinition],
  "startNodeId": "r1_…",                // muss in Runde 1 liegen
  "nodes": { "<id>": StoryNode },
  "endings": [StoryEnding]
}
```

## RoleDefinition

```jsonc
{
  "id": "murderer",              // stabil, ohne Emoji — darauf verweisen forRole/onlyForRole
  "name": "Der Mörder 🪓",
  "allegiance": "traitor",       // town | traitor | neutral
  "secretPrompt": "…",           // privat; darf {{rolePlayer:<id>}} enthalten
  "minPlayers": 6,               // optional: Rolle erst ab dieser Spielerzahl
  "filler": true                 // optional: Füllrolle für alle übrigen Plätze
}
```

Kernrollen (ohne `filler`) werden **in Definitionsreihenfolge** vergeben →
Verräter-Rolle nach oben. Die Sitzordnung für `{{player:N}}` wird separat
gemischt und verrät daher keine Rolle.

## StoryNode

```jsonc
{
  "id": "r4_speisewagen",        // = Schlüssel in nodes
  "round": 4, "act": 2,          // act muss zur Runde passen
  "title": "…",
  "publicNarrative": "…",        // 130–180 Wörter
  "privateInsights": [
    { "forRole": "doctor", "requiresFlag": "autopsy_done", "secretText": "…" } // 40–70 Wörter
  ],                             // forRole und/oder requiresFlag Pflicht; beide → beides muss gelten
  "drinkingHook": DrinkingHook,
  "interaction": Interaction,
  "branches": [Branch]           // letzter = fallback
}
```

`requiresFlag` prüft erst Spieler-Flags, dann globale Flags. Jedes abgefragte
Flag muss irgendwo gesetzt werden (Tippfehler-Schutz).

### Interaction

```jsonc
{
  "mode": "majority_branch",     // | role_sabotage_check | suspect_vote
  "deadlineSec": 90,             // 15–600
  "discussionPrompt": "…",
  "choices": [
    { "id": "search", "label": "…" },
    { "id": "bribe", "label": "…", "requiresSipsOrJoker": 2 },          // Bezahlen mit Schlucken/Joker
    { "id": "lock", "label": "…", "requires": [{ "var": "hinweise", "atLeast": 3 }] },
    { "id": "wipe", "label": "…", "onlyForRole": "murderer", "coverAs": "search" }
  ]
}
```

- Mindestens **zwei öffentliche Optionen ohne `requires`**.
- Geheime Wahl (`onlyForRole`) braucht `coverAs`: in der Auszählung erscheint
  sie als diese öffentliche Wahl. Für alle anderen existiert sie nicht.
- `role_sabotage_check` braucht mindestens eine geheime Wahl.
- `suspect_vote`: `choices: []`, jeder stimmt für einen Spieler. Gleichstand →
  niemand verdächtigt. Jede Verdächtigungsrunde überschreibt `{{suspect}}`.

### Branch

```jsonc
{
  "id": "r4_wipe",
  "trigger": { "type": "choice_selected_by_any", "choiceId": "wipe" },
  "conditions": [{ "flag": "dining_car_locked" }],   // optional, zusätzlich zum Trigger
  "resolutionText": "…",                             // 60–90 Wörter, wird zum Rückblick der Folgerunde
  "stateChanges": StateChanges,
  "nextNodeId": "r5_…"                               // Runde 10: "EVALUATE_ENDING"
}
```

| Trigger | Bedeutung |
|---|---|
| `choice_majority` `{choiceId}` | relative Mehrheit, eindeutig (Gleichstand → nein) |
| `choice_selected_by_any` `{choiceId}` | mindestens eine Person hat es gewählt (auch geheime Wahlen) |
| `choice_threshold` `{choiceId, minShare}` | Anteil aller Spieler ≥ minShare (0–1) |
| `suspect_has_role` `{roleId}` | nur `suspect_vote` |
| `suspect_has_allegiance` `{allegiance}` | nur `suspect_vote` |
| `fallback` | immer; muss der letzte Ast sein, ohne `conditions` |

### StateChanges

```jsonc
{
  "panikDelta": 10, "hinweiseDelta": 1, "misstrauenDelta": -5,
  "setFlags": ["conductor_injured"], "clearFlags": ["…"],
  "grantPlayerFlags": [{ "to": "choosers:search", "flag": "has_bloody_key" }],
  "rememberEvent": { "kind": "accused", "text": "{{suspect}} wurde im Speisewagen festgesetzt." }
}
```

Empfänger für `grantPlayerFlags.to`: `all`, `suspect`, `hookTargets`,
`role:<id>`, `choosers:<choiceId>` (nicht in Hook-Effekten).
Unbekannte Felder sind Fehler.

### DrinkingHook

```jsonc
{
  "type": "nerve_check",         // alibi_toast | nerve_check | interrogation_bailout | secret_pact
  "publicInstruction": "…",
  "sips": 1,                     // 0–5; 0 = reine Bestätigung
  "jokerAllowed": true,
  "targets": "all",              // optional: all | suspect | pair_random | random_one | role:<id>
  "privateInstruction": "…",     // nur für Betroffene; Pflicht bei secret_pact
  "reward": { "secretText": "…", "grantFlag": "…" },   // sofort beim Bestätigen
  "onComplete": StateChanges,    // einmal pro Runde, im Rundenbudget
  "onSkip": StateChanges
}
```

| Typ | Standard-Ziel | „erfüllt", wenn |
|---|---|---|
| `alibi_toast` | alle | alle bestätigt haben |
| `nerve_check` | alle | mindestens eine Person bezahlt hat |
| `interrogation_bailout` | zuletzt Verdächtigte (sonst Los) | das Ziel bezahlt hat |
| `secret_pact` | zwei zufällige | beide angestoßen haben; öffentlich unsichtbar |

Bezahlt wird mit `payWith: "sips"` (Ehrensystem → `sipsTaken`) oder
`payWith: "joker"` (begrenzt pro Spiel).

## StoryEnding

```jsonc
{
  "id": "caught_with_proof",
  "title": "…", "winnerTeam": "Die Passagiere", "winnerAllegiance": "town", // | traitor | neutral | none
  "conditions": [{ "suspectAllegiance": "traitor" }, { "var": "hinweise", "atLeast": 6 }],
  "summary": "…",                // {{traitor}}, {{condemned}}, {{rolePlayer:id}}, {{var:x}} erlaubt
  "penalties": [{ "who": "allegiance:traitor", "sips": 3, "reason": "…" }],
  "rewards": [{ "who": "winners", "points": 50 }]
}
```

Das erste passende Ende gewinnt; das **letzte hat keine Bedingungen**.
`who`: `all`, `winners`, `losers`, `suspect`, `role:<id>`, `allegiance:<x>`.

Bedingungen (überall gleich): `{var, atLeast?, atMost?}`, `{flag}`, `{notFlag}`,
`{suspectRole}`, `{suspectAllegiance}`, `{noSuspect: true}`, `{minPlayers}`.

## Platzhalter

| Token | öffentlich | privat |
|---|---|---|
| `{{player:N\|Ersatz}}`, `{{randomPlayer}}`, `{{var:x}}`, `{{suspect\|niemand}}`, `{{event:kind}}` | ✔ | ✔ |
| `{{hookTarget}}` (nicht bei `secret_pact`) | ✔ | ✔ |
| `{{rolePlayer:id}}`, `{{pactPartner}}` | ✘ Fehler | ✔ |

## Laufzeit-API (für gameRooms.js)

`assignGraphRoles` → `createGraphState` → pro Runde `submitChoice` /
`confirmHook` → `resolveNode` (Ast + Hook auswerten, Rückblick setzen) →
`advanceGraph` (Folgeknoten betreten oder nach Runde 10 `evaluateEnding`).
Für die Clients: `publicNodeState(gs)` und `privateNodeState(gs, players, id)`.
