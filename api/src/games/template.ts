/**
 * Gemeinsame Werkzeuge beider Story-Formate (Storylet-Pool und Erzaehlgraph).
 * Nutzt WebCrypto (`crypto.getRandomValues`), laeuft identisch in Cloudflare
 * Workers und Node 24.
 */

export function randomInt(max: number): number;
export function randomInt(min: number, max: number): number;
export function randomInt(minOrMax: number, maybeMax?: number): number {
  const min = maybeMax === undefined ? 0 : minOrMax;
  const max = maybeMax === undefined ? minOrMax : maybeMax;
  const range = max - min;
  if (range <= 0) return min;
  const maxValid = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= maxValid);
  return min + (value % range);
}

/** Fisher-Yates mit WebCrypto. */
export function shuffle<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface TemplateContext {
  players?: { id?: string; name: string | null }[];
  picks?: Record<string, string[]>;
  role?: string | null;
  other?: string | null;
  traitor?: string | null;
  condemned?: string | null;
  variables?: Record<string, number>;
  memory?: { kind: string; playerName?: string; text?: string }[];
  suspect?: string | null;
  hookTarget?: string | null;
  pactPartner?: string | null;
  roleHolders?: Record<string, string>;
  caseValues?: Record<string, string>;
  casePrivateValues?: Record<string, string>;
}

/** Ersetzt die Platzhalter einer Vorlage (v1/v2 Storylets und v3 Erzaehlgraph). */
export function renderTemplate(template: unknown, ctx: TemplateContext): string {
  if (typeof template !== "string") return "";

  const players = ctx.players || [];
  const randomName = players.length ? players[randomInt(players.length)].name : null;

  return template.replace(/\{\{([^}]+)\}\}/g, (match, body: string) => {
    const [token, fallback] = body.split("|");
    const [kind, arg] = token.trim().split(":");

    let value: string | null | undefined = null;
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
        value = options.length ? options[randomInt(options.length)] : null;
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
        value =
          ctx.variables && ctx.variables[arg] !== undefined ? String(ctx.variables[arg]) : null;
        break;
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
        value = ctx.roleHolders && ctx.roleHolders[arg] ? ctx.roleHolders[arg] : null;
        break;
      case "case":
        value = ctx.caseValues && ctx.caseValues[arg] !== undefined ? ctx.caseValues[arg] : null;
        break;
      case "casePrivate":
        value =
          ctx.casePrivateValues && ctx.casePrivateValues[arg] !== undefined
            ? ctx.casePrivateValues[arg]
            : null;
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
