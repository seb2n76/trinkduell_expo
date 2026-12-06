# Story-Engine v3 — Erzählgraph (Schema-Referenz)

Laufzeit: [`api/src/games/storyGraph.ts`](../api/src/games/storyGraph.ts) ·
Raum-Integration: [`api/src/games/GameRoom.ts`](../api/src/games/GameRoom.ts) ·
Tests: [`tests/storyGraph.test.js`](../tests/storyGraph.test.js)

Eine Story im Format `"format": "graph"` wird beim Modulstart von
`validateGraph()` geprüft. **Strukturfehler → Story wird nicht geladen.**
Textlängen sind beim Laden nur Warnungen; der Content-Test prüft sie mit
`{ strictText: true }` als Pflicht.

## Die drei Gesetze (erweitert nach Freigabe vom 01.12.2026 & 06.12.2026)

1. **Feste Rundenanzahl pro Kapitel (`totalRounds`, Standard 10, zulässig 8–10; Kampagnen-Freigabe `docs/story/FREIGABE_KAMPAGNEN.md`, 06.12.2026).**
   - Eine Story darf entweder ein einzelner Erzählgraph (Kurzspiel, 1 Kapitel) oder eine **Kampagne aus 1–4 Kapiteln** (`chapters`) sein.
   - Innerhalb **jedes Kapitels** gilt Gesetz 1 streng: 8–10 Runden, strenge Sprünge `N → N+1`, keine vorzeitigen Enden.
   - 10 Runden (Express K1/K3, Königshof): Akt I = R1–3, Akt II = R4–7, Akt III = R8–10.
   - 8–9 Runden (Haunted Manor, Express K2): Akt I = R1–2 (bei 8) bzw. R1–3 (bei 9), Akt II = Mitte, Akt III = Finale.
   - Nur Äste der letzten Runde eines Kapitels zeigen auf `EVALUATE_ENDING`. Bei Zwischenkapiteln liefert `EVALUATE_ENDING` das **Kapitel-Ende plus Carryover** (`extractCarryover` / `applyCarryover`), beim letzten Kapitel das **Kampagnen-Finale**.
   - Stories ohne `chapters` verhalten sich 100 % unverändert.
2. **Ein Ast pro Runde.** Die Äste werden von oben nach unten geprüft, der
   erste passende gewinnt, der letzte ist immer `fallback`.
3. **Rundenbudget je Variable.** Ast + Trink-Hook (+ Raum-Effekt) einer Runde teilen sich:

   | Variable | Modus | pro Runde | Wertebereich |
   |---|---|---|---|
   | `panik` / `misstrauen` | Deduktion (Express) | −15 … +20 | 0–100 |
   | `hinweise` | Deduktion (Express) | −1 … +1 | 0–10 |
   | `stabilitaet` / `unruhe` | Intrige (Königshof) | −15 … +20 | 0–100 |
   | `licht` | Flucht (Manor) | −20 … +15 | 0–100 |
   | `siegel` | Flucht (Manor) | −1 … +2 | 0–6 |

   Ein einzelnes Delta außerhalb des Budgets ist ein Validierungsfehler.

## Textlängen (handytauglich, `strictText: true`)

| Feld | Deduktion Kapitel 1 (Express K1) | Intrige, Flucht & Kampagnen-Kapitel ≥ 2 (`COMPACT_TEXT_LIMITS`) |
|---|---|---|
| `publicNarrative` | **70–130** | **50–90** |
| `resolutionText` | **35–75** | **28–65** |
| `secretText` (`privateInsights` / `roomInsight`) | **20–55** | **15–45** |

## Vorgeschaltete Sprechphase (`node.discuss`)

Ausgewählte Knoten definieren optional `discuss` (`seconds`: 45–90, vom Host überspringbar):
- `interrogation_spotlight` — Verhör / Alibi-Prüfung mit klarem Sprechauftrag für 1–2 Spieler.
- `table_negotiation` — Offene Verhandlung am Tisch vor geheimer Abstimmung.
- `group_reconstruction` — Jeder Spieler erhält ein **streng privates Fragment** (`privateFragments`, niemals im öffentlichen Zustand!) und muss es laut am Tisch abgleichen.

## Eigenständige Spielmodi (`story.mechanics`)

- **`mode: "deduction"`** *(Standard, Mitternachts-Express)*: 3-Merkmals-Matrix, Mörder-Suche, `suspect_vote`, geheime Variablen.
- **`mode: "intrigue"`** *(Königshof)*: persönlicher Einfluss (`playerInfluence`, 0–12, Start 3), feste `pactRounds` (`offer_pact`, `respond_pact`, `cancel_pact`), Ratsabstimmungen `council_vote` mit Einfluss-Gewicht (`0/+1/+2` Stimmen, `noSelfVote` in R10) und Multi-Gewinner-Enden (`pactChronicle`).
- **`mode: "escape"`** *(Haunted Manor)*: 100 % Co-Op, Grundriss `story.rooms`, Raum-Aufteilung `room_split` mit raum-exklusiven Beobachtungen & Hinweisen, `room_visited_*` / `room_empty_*` Flags, sichtbare Ressourcen (`visibleResources: ["licht", "siegel"]`), Uhrzeit `clockTime` und aktive Eingeschlossene (`trappedPlayerIds`, `onlyForTrapped`, `escapeSelf`, `escapeReport`).

## Story

```jsonc
{
  "id": "murder_express_v3",
  "format": "graph",
  "title": "…", "subtitle": "…", "genre": "…", "durationMinutes": 35,
  "minPlayers": 4, "maxPlayers": 8,
  "themeColor": "#…", "accentColor": "#…", "icon": "train", "tagline": "…", "description": "…",
  "jokersPerPlayer": 2,                 // optional, Standard 2
  "variables": { "panik": 10 },         // optional, Startwerte
  "variableBounds": { "panik": [0, 100] }, // optional
  "caseVariants": [CaseVariant],        // optional: beim Start einmalig ausgeloste Fallvariante
  "manifestTraits": [ManifestTrait],    // optional: genau 3 binäre Merkmale für Passagier-Matrix
  "clues": { "<id>": ClueDefinition },  // optional: private Hinweis-Objekte fürs Notizbuch
  "roles": [RoleDefinition],
  "startNodeId": "r1_…",                // muss in Runde 1 liegen
  "nodes": { "<id>": StoryNode },
  "endings": [StoryEnding]
}
```

### Fallvarianten & Passagier-Matrix (`caseVariants`, `manifestTraits`)

```jsonc
"caseVariants": [
  {
    "id": "patent_gift",
    "title": "Das gestohlene Patent",
    "summary": "…",
    "publicFields": { "weapon": "Blausäure im Tokajer", "timeOfDeath": "23:40 Uhr" },
    "privateFields": { "killerBriefing": "…" }
  }
],
"manifestTraits": [
  { "key": "sektor", "label": "Wagen", "values": ["Vorderwagen", "Hinterwagen"] },
  { "key": "zustieg", "label": "Zustieg", "values": ["Wien", "Prag"] },
  { "key": "mantel", "label": "Mantel", "values": ["Wollmantel", "Trenchcoat"] }
]
```

Beim Start wählt `assignGraphRoles` einmalig eine Variante und generiert für
4–8 Spieler eindeutige 3-Merkmals-Bordkarten (`manifest`), sodass drei
Unschuldige immer je 2 Merkmale mit dem Mörder teilen. Automatisch gesetzte
Platzhalter: `{{case:killer_<key>}}` (öffentlich & privat),
`{{casePrivate:decoy_<key>}}` (nur privat).

### Hinweis-Objekte (`clues`) & Notizbuch

```jsonc
"clues": {
  "clue_wing_primary": {
    "id": "clue_wing_primary",
    "title": "Zwischentür im Gang",
    "category": "spur",            // spur | kontext | notiz
    "text": "Spuren führen Richtung {{case:killer_sektor}}.",
    "isFake": false                // strikt serverseitig — nie im Client-JSON!
  }
}
```

Hinweise werden über `role.startingClues`, `stateChanges.grantClues` oder
`drinkingHook.reward.grantClue` privat zugeteilt. Mit `shareClue` (API-Aktion
`share_clue`) kann jeder Spieler **1× pro Runde** eine Hinweis-Karte privat
einem Mitspieler zeigen (inkl. Falschspuren; `isFake` bleibt geheim).

## RoleDefinition

```jsonc
{
  "id": "murderer",              // stabil, ohne Emoji — darauf verweisen forRole/onlyForRole
  "name": "Der Mörder",
  "allegiance": "traitor",       // town | traitor | neutral
  "secretPrompt": "…",           // privat; darf {{rolePlayer:<id>}} und {{casePrivate:...}} enthalten
  "startingClues": ["…"],        // optional: IDs aus story.clues
  "personalGoal": {              // optional: geheimes Nebenziel (ausgewertet im Finale)
    "label": "Überstehe das Spiel, ohne verdächtigt zu werden.",
    "conditions": [{ "neverSuspected": true }],
    "bonusPoints": 25
  },
  "minPlayers": 6,               // optional: Rolle erst ab dieser Spielerzahl
  "filler": true                 // optional: Füllrolle für alle übrigen Plätze
}
```

Kernrollen (ohne `filler`) werden **in Definitionsreihenfolge** vergeben →
Verräter-Rolle nach oben. Die Sitzordnung für `{{player:N}}` und die Reihenfolge
des `manifest` werden separat gemischt und verraten keine Rolle.

## StoryNode

```jsonc
{
  "id": "r4_speisewagen",        // = Schlüssel in nodes
  "round": 4, "act": 2,          // act muss zur Runde passen
  "title": "…",
  "publicNarrative": "…",        // 70–130 Wörter
  "privateInsights": [
    { "forRole": "doctor", "requiresFlag": "obduktion_gruendlich", "secretText": "…" } // 20–55 Wörter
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
  "deadlineSec": 120,            // 15–600
  "discussionPrompt": "…",
  "choices": [
    { "id": "search", "label": "…" },
    { "id": "bribe", "label": "…", "requiresSipsOrJoker": 1, "alternativeLabel": "Kurzes Alibi nennen" },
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
  "conditions": [{ "flag": "tatort_gesichert" }],    // optional, zusätzlich zum Trigger
  "callbackHint": "Weil ihr in Runde 1 den Tatort gesichert habt …", // optional, sichtbar im Client
  "keyDecision": "Tatort im Salonwagen abgeriegelt", // optional, Kandidat für Top-3 im Finale
  "impactWeight": 3,                                 // optional, Gewichtung für Top-3
  "resolutionText": "…",                             // 35–75 Wörter, wird zum Rückblick der Folgerunde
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
  "setFlags": ["tatort_gesichert"], "clearFlags": ["…"],
  "grantPlayerFlags": [{ "to": "choosers:search", "flag": "hat_notiz" }],
  "grantClues": [{ "to": "role:doctor", "clueId": "clue_gear_primary", "source": "Obduktion" }],
  "rememberEvent": { "kind": "accused", "text": "{{suspect}} wurde im Tunnel verdächtigt." }
}
```

Empfänger für `grantPlayerFlags.to` und `grantClues.to`: `all`, `suspect`, `hookTargets`,
`role:<id>`, `choosers:<choiceId>` (nicht in Hook-Effekten).
Unbekannte Felder sind Fehler.

### DrinkingHook

```jsonc
{
  "type": "nerve_check",         // alibi_toast | nerve_check | interrogation_bailout | secret_pact
  "publicInstruction": "…",
  "sips": 1,                     // 0–5; 0 = reine Bestätigung
  "jokerAllowed": true,
  "alternativeLabel": "Kurze Alibi-Antwort am Tisch (statt Schluck)", // Apple 1.4.3
  "targets": "all",              // optional: all | suspect | pair_random | random_one | role:<id>
  "privateInstruction": "…",     // nur für Betroffene; Pflicht bei secret_pact
  "reward": {
    "secretText": "…",
    "grantFlag": "…",
    "grantClue": { "clueId": "…", "source": "Mut-Probe" }
  },
  "onComplete": StateChanges,    // einmal pro Runde, im Rundenbudget
  "onSkip": StateChanges
}
```

Bezahlt wird mit `payWith: "sips"` (Ehrensystem, Wasser zählt genauso),
`payWith: "joker"` (begrenzt pro Spiel) oder `payWith: "alternative"` (immer
gleichwertige Alternative ohne Alkoholzwang, Apple 1.4.3).

## StoryEnding

```jsonc
{
  "id": "meisterdetektiv_triumph",
  "title": "…", "winnerTeam": "Die Passagiere", "winnerAllegiance": "town", // | traitor | neutral | none
  "conditions": [{ "suspectRole": "murderer" }, { "var": "hinweise", "atLeast": 5 }],
  "endingReason": "Richtiger Täter überführt mit {{var:hinweise}} gesicherten Hinweisen.",
  "summary": "…",                // {{traitor}}, {{condemned}}, {{rolePlayer:id}}, {{var:x}}, {{case:x}} erlaubt
  "penalties": [{ "who": "allegiance:traitor", "sips": 2, "reason": "…" }],
  "rewards": [{ "who": "winners", "points": 80 }]
}
```

Das erste passende Ende gewinnt; das **letzte hat keine Bedingungen**.
`evaluateEnding` liefert zusätzlich `roleReveals`, `caseTruth` und die Top-3 `keyDecisions`.

Bedingungen (überall gleich): `{var, atLeast?, atMost?}`, `{flag}`, `{notFlag}`,
`{suspectRole}`, `{suspectAllegiance}`, `{noSuspect: true}`, `{minPlayers}`,
`{neverSuspected: true}` & `{endingNotAllegiance}` (in `personalGoal`).

## Platzhalter

| Token | öffentlich | privat |
|---|---|---|
| `{{player:N\|Ersatz}}`, `{{randomPlayer}}`, `{{var:x}}`, `{{suspect\|niemand}}`, `{{event:kind}}` | ✔ | ✔ |
| `{{case:feld}}` (Fallvariante + `killer_<trait>`), `{{hookTarget}}` (nicht bei `secret_pact`) | ✔ | ✔ |
| `{{rolePlayer:id}}`, `{{pactPartner}}`, `{{casePrivate:feld}}` (inkl. `decoy_<trait>`) | ✘ Fehler | ✔ |

## Laufzeit-API (`GameRoom.ts`)

`assignGraphRoles` → `createGraphState` → pro Runde `submitChoice` /
`confirmHook` / `shareClue` → `resolveNode` (Ast + Hook auswerten, Rückblick &
Callback setzen) → `advanceGraph` (Folgeknoten betreten oder nach Runde 10
`evaluateEnding`).
Für die Clients: `publicNodeState(gs, players)` (ohne geheime Zahlen, mit
`tension`-Stufen und `waitingNames`) und `privateNodeState(gs, players, id)`.
