const crypto = require("crypto");

/**
 * Gemeinsame Werkzeuge beider Story-Formate (Storylet-Pool und Erzählgraph).
 *
 * Eigenes Modul, weil storyEngine.js den Graphen beim Laden validiert und
 * storyGraph.js umgekehrt die Platzhalter braucht — ohne diese Trennung
 * entstünde ein zirkulärer require.
 */

/**
 * Fisher-Yates mit crypto. Das frühere `sort(() => Math.random() - 0.5)` war
 * kein Mischen: es liefert je nach Sortieralgorithmus messbar ungleiche
 * Verteilungen — und wer welche Rolle bekommt, ist die eine Sache in diesem
 * Spiel, die wirklich zufällig sein muss.
 */
function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Ersetzt die Platzhalter einer Vorlage.
 *
 *   {{player:2|Ersatz}}  Name des 2. Spielers der übergebenen Reihenfolge
 *   {{randomPlayer}}     zufälliger Spieler — innerhalb EINES Aufrufs stabil,
 *                        damit „X wirkt seltsam. Ist X besessen?" dieselbe
 *                        Person meint
 *   {{lastPlayer}}       letzter Spieler der Reihenfolge
 *   {{pick:key}}         zufälliger Eintrag aus chapter.picks[key]
 *   {{role}}             Rollenname (nur in Rollen-Prompts)
 *   {{traitor}} {{condemned}}   Namen im Finale
 *   {{var:name}}         Story-Variable im Finale
 *   {{memory:kind}}      Name der Person, die zuletzt etwas dieser Art tat
 *
 * Nur im Erzählgraphen (v3):
 *   {{suspect}}          die zuletzt per Abstimmung verdächtigte Person
 *   {{event:kind}}       Text des letzten gemerkten Ereignisses dieser Art
 *   {{hookTarget}}       wer vom Trink-Hook dieser Runde betroffen ist
 *   {{rolePlayer:id}}    Name der Person mit dieser Rolle — NUR in privaten
 *                        Texten; der Validator lehnt ihn in öffentlichen ab
 *   {{pactPartner}}      Partner im geheimen Pakt — ebenfalls nur privat
 */
function renderTemplate(template, ctx) {
  if (typeof template !== "string") return "";

  const players = ctx.players || [];
  // Einmal ziehen, nicht pro Vorkommen.
  const randomName = players.length
    ? players[crypto.randomInt(players.length)].name
    : null;

  return template.replace(/\{\{([^}]+)\}\}/g, (match, body) => {
    const [token, fallback] = body.split("|");
    const [kind, arg] = token.trim().split(":");

    let value = null;
    switch (kind) {
      case "player": {
        const index = Number.parseInt(arg, 10) - 1;
        value = players[index] ? players[index].name : null;
        break;
      }
      case "randomPlayer":
        value = randomName;
        break;
      case "lastPlayer":
        value = players.length ? players[players.length - 1].name : null;
        break;
      case "pick": {
        const options = (ctx.picks && ctx.picks[arg]) || [];
        value = options.length ? options[crypto.randomInt(options.length)] : null;
        break;
      }
      case "role":
        value = ctx.role || null;
        break;
      case "other":
        value = ctx.other || null;
        break;
      case "traitor":
        value = ctx.traitor || null;
        break;
      case "condemned":
        value = ctx.condemned || null;
        break;
      case "var":
        value = ctx.variables && ctx.variables[arg] !== undefined
          ? String(ctx.variables[arg])
          : null;
        break;
      // Rückgriff auf das Sitzungsgedächtnis: der Name der Person, die
      // zuletzt etwas dieser Art getan hat.
      case "memory": {
        const treffer = (ctx.memory || []).filter((m) => m.kind === arg);
        value = treffer.length ? treffer[treffer.length - 1].playerName : null;
        break;
      }
      case "event": {
        const treffer = (ctx.memory || []).filter((m) => m.kind === arg && m.text);
        value = treffer.length ? treffer[treffer.length - 1].text : null;
        break;
      }
      case "suspect":
        value = ctx.suspect || null;
        break;
      case "hookTarget":
        value = ctx.hookTarget || null;
        break;
      case "pactPartner":
        value = ctx.pactPartner || null;
        break;
      case "rolePlayer":
        // Ohne roleHolders im Kontext (öffentliche Texte) bleibt es beim
        // Ersatztext — selbst wenn der Validator einmal etwas übersieht.
        value = ctx.roleHolders && ctx.roleHolders[arg] ? ctx.roleHolders[arg] : null;
        break;
      default:
        value = null;
    }

    if (value === null || value === undefined || value === "") {
      return fallback !== undefined ? fallback : match;
    }
    return value;
  });
}

module.exports = { shuffle, renderTemplate };
