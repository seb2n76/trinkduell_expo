#!/usr/bin/env node
/**
 * Erzeugt die statische Website fuer `trinkduell.com` unter `site/dist/`.
 *
 * Liest Datenschutz, AGB, Impressum und FAQ direkt aus `src/legal/content.ts`
 * (Node 24 native TypeScript-Ausfuehrung), damit App und Website garantiert
 * immer denselben Wortlaut ausliefern. Kein Framework, keine Tracking-Skripte,
 * keine Cookies, keine externen Font-CDNs.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  FAQ_ITEMS,
  HELP_HOTLINE,
  HELP_LIMIT_URL,
  IMPRINT_SECTIONS,
  PRIVACY_SECTIONS,
  SUPPORT_EMAIL,
  TERMS_SECTIONS,
} from "../src/legal/content.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(__dirname, "dist");

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function linkifyParagraph(text) {
  const escaped = escapeHtml(text);
  return escaped
    .replace(
      /(https:\/\/[^\s)<]+)/g,
      '<a href="$1" rel="noopener noreferrer" target="_blank">$1</a>'
    )
    .replace(
      /([a-zA-Z0-9._%+-]+@trinkduell\.com)/g,
      '<a href="mailto:$1">$1</a>'
    )
    .replace(/\n/g, "<br>");
}

function renderParagraphs(body) {
  return body
    .split(/\n\n+/)
    .map((p) => `<p>${linkifyParagraph(p.trim())}</p>`)
    .join("\n");
}

function renderLayout({ title, description, activePath, content }) {
  const nav = [
    { href: "/", label: "Start" },
    { href: "/support", label: "Support" },
    { href: "/konto-loeschen", label: "Konto löschen" },
    { href: "/datenschutz", label: "Datenschutz" },
    { href: "/agb", label: "AGB" },
    { href: "/impressum", label: "Impressum" },
  ];

  const navHtml = nav
    .map((item) => {
      const active = activePath === item.href ? ' class="active" aria-current="page"' : "";
      return `<a href="${item.href}"${active}>${escapeHtml(item.label)}</a>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} – TrinkDuell</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="theme-color" content="#020617">
  <link rel="icon" type="image/png" href="/favicon.png">
  <style>
    :root {
      --bg: #020617;
      --surface: #0f172a;
      --surface-alt: #1e293b;
      --line: rgba(148, 163, 184, 0.18);
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #22d3ee;
      --accent-2: #c084fc;
      --warning: #fbbf24;
      --danger: #f87171;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.65;
      -webkit-font-smoothing: antialiased;
    }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    header {
      border-bottom: 1px solid var(--line);
      background: rgba(2, 6, 23, 0.92);
      position: sticky;
      top: 0;
      backdrop-filter: blur(10px);
      z-index: 10;
    }
    .wrap { max-width: 960px; margin: 0 auto; padding: 0 20px; }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 0;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-weight: 900;
      letter-spacing: 0.08em;
      color: var(--text);
      font-size: 1rem;
    }
    .brand:hover { text-decoration: none; }
    .brand img { width: 32px; height: 32px; border-radius: 8px; }
    .brand span { color: var(--accent); }
    nav { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.9rem; font-weight: 600; }
    nav a { color: var(--muted); }
    nav a.active, nav a:hover { color: var(--text); text-decoration: none; }
    main { padding: 40px 0 64px; }
    h1 { font-size: clamp(1.75rem, 4vw, 2.5rem); line-height: 1.15; margin: 0 0 12px; font-weight: 900; }
    h2 { font-size: 1.2rem; margin: 0 0 10px; color: var(--accent); font-weight: 800; }
    h3 { font-size: 1.02rem; margin: 0 0 8px; font-weight: 800; }
    p { margin: 0 0 12px; color: var(--muted); }
    .lead { font-size: 1.08rem; color: #cbd5e1; max-width: 62ch; }
    .hero {
      padding: 28px 0 36px;
      border-bottom: 1px solid var(--line);
      margin-bottom: 36px;
    }
    .badge-row { display: flex; flex-wrap: wrap; gap: 10px; margin: 22px 0 18px; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 12px 18px;
      border-radius: 14px;
      font-weight: 800;
      font-size: 0.92rem;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--text);
    }
    .btn-primary {
      background: var(--accent);
      color: #020617;
      border-color: transparent;
    }
    .btn-primary:hover { text-decoration: none; opacity: 0.92; }
    .btn-muted { color: var(--muted); cursor: default; }
    .btn-muted:hover { text-decoration: none; }
    .pill {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      background: rgba(34, 211, 238, 0.12);
      color: var(--accent);
      margin-bottom: 14px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 16px;
      margin: 24px 0 36px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 20px;
      padding: 20px;
    }
    .card p:last-child { margin-bottom: 0; }
    .shot-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 16px;
      margin: 18px 0 36px;
    }
    .shot {
      aspect-ratio: 9 / 19;
      background: linear-gradient(160deg, #0f172a, #1e293b);
      border: 1px dashed rgba(34, 211, 238, 0.35);
      border-radius: 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 18px;
    }
    .shot strong { color: var(--text); font-size: 0.95rem; margin-bottom: 6px; }
    .shot span { color: var(--muted); font-size: 0.82rem; }
    .notice {
      background: rgba(251, 191, 36, 0.08);
      border: 1px solid rgba(251, 191, 36, 0.3);
      border-radius: 18px;
      padding: 18px 20px;
      margin-top: 28px;
    }
    .notice h2, .notice h3 { color: var(--warning); font-size: 0.95rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .notice p { color: #fde68a; font-size: 0.92rem; }
    .notice a { color: #fef08a; text-decoration: underline; }
    .section {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 18px;
      padding: 20px 22px;
      margin-bottom: 16px;
    }
    .section p:last-child { margin-bottom: 0; }
    details.faq {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 14px 18px;
      margin-bottom: 12px;
    }
    details.faq summary {
      cursor: pointer;
      font-weight: 800;
      color: var(--text);
      list-style: none;
    }
    details.faq summary::-webkit-details-marker { display: none; }
    details.faq[open] summary { color: var(--accent); margin-bottom: 10px; }
    ol.steps { padding-left: 20px; color: #cbd5e1; margin: 12px 0; }
    ol.steps li { margin-bottom: 8px; }
    footer {
      border-top: 1px solid var(--line);
      padding: 24px 0 40px;
      font-size: 0.86rem;
      color: var(--muted);
    }
    .footer-inner {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
      align-items: center;
    }
    .footer-links { display: flex; flex-wrap: wrap; gap: 16px; }
  </style>
</head>
<body>
  <header>
    <div class="wrap topbar">
      <a class="brand" href="/">
        <img src="/icon.svg" alt="TrinkDuell Logo">
        TRINK<span>DUELL</span>
      </a>
      <nav aria-label="Hauptnavigation">${navHtml}</nav>
    </div>
  </header>
  <main class="wrap">
    ${content}
  </main>
  <footer>
    <div class="wrap footer-inner">
      <div>© 2026 TrinkDuell · Ab 18 Jahren · Keine Tracking-Cookies</div>
      <div class="footer-links">
        <a href="/support">Support</a>
        <a href="/konto-loeschen">Konto löschen</a>
        <a href="/datenschutz">Datenschutz</a>
        <a href="/agb">AGB</a>
        <a href="/impressum">Impressum</a>
      </div>
    </div>
  </footer>
</body>
</html>`;
}

function renderLegalPage({ title, subtitle, description, activePath, sections }) {
  const body = `
    <span class="pill">${escapeHtml(subtitle)}</span>
    <h1>${escapeHtml(title)}</h1>
    <p class="lead">Dieser Text ist wortgleich zur Ansicht in der TrinkDuell-App.</p>
    <div style="margin-top: 24px;">
      ${sections
        .map(
          (s) => `<section class="section">
        <h2>${escapeHtml(s.title)}</h2>
        ${renderParagraphs(s.body)}
      </section>`
        )
        .join("\n")}
    </div>
  `;
  return renderLayout({ title, description, activePath, content: body });
}

function renderHomePage() {
  const content = `
    <section class="hero">
      <span class="pill">Ab 18 Jahren · Spiele &amp; Freunde</span>
      <h1>Der Spielabend mit deinen Freunden — alles an einem Ort.</h1>
      <p class="lead">
        TrinkDuell bringt 8 Partyspiele (inkl. Live-Story-RPG mit Raum-Code), Freundesgruppen,
        Events, Quests und einen fairen Getränke-Tracker mit Hydrations-Bonus zusammen.
        Wasser und alkoholfreie Getränke zählen genauso mit — in jedem Spiel gibt es immer eine Alternative.
      </p>
      <div class="badge-row">
        <a class="btn btn-primary" href="https://webapp.trinkduell.com" rel="noopener noreferrer">Web-App öffnen</a>
        <!-- Store-Links einsetzen, sobald die Eintraege im App Store und bei Google Play live sind -->
        <span class="btn btn-muted" aria-disabled="true">App Store (folgt in Kürze)</span>
        <span class="btn btn-muted" aria-disabled="true">Google Play (folgt in Kürze)</span>
      </div>
    </section>

    <section>
      <h2>Was dich in TrinkDuell erwartet</h2>
      <div class="grid">
        <article class="card">
          <h3>8 Partyspiele &amp; Story-RPG</h3>
          <p>Von „Ich hab noch nie“, „Wer würde eher“, „Wortbombe“ und „Busfahrer“ bis zu interaktiven Mehrspieler-Krimis per Raum-Code.</p>
        </article>
        <article class="card">
          <h3>Freunde, Gruppen &amp; Events</h3>
          <p>Private Gruppen mit Chat, Quests und Einladungscodes sowie zeitbegrenzte Events für einzelne Abende.</p>
        </article>
        <article class="card">
          <h3>Fairer Rahmen &amp; Kater-Schutz</h3>
          <p>Zwischenwasser bringt +25 % Bonus-XP, alkoholfreie Getränke zählen gleichwertig und jede Spielkarte bietet eine Alternative zum Trinken.</p>
        </article>
        <article class="card">
          <h3>Datenschutz by Default</h3>
          <p>Standort standardmäßig aus, EXIF-Daten werden vor dem Upload entfernt, EU-Datenbank, keine Werbung und kein Tracking.</p>
        </article>
      </div>
    </section>

    <section>
      <h2>Einblick in die App</h2>
      <p>Die finalen Store-Screenshots werden hier ergänzt, sobald der Store-Eintrag veröffentlicht ist.</p>
      <div class="shot-grid">
        <div class="shot"><strong>Dashboard &amp; Schnellwahl</strong><span>Screenshot-Platzhalter 1</span></div>
        <div class="shot"><strong>Partyspiele &amp; Story-RPG</strong><span>Screenshot-Platzhalter 2</span></div>
        <div class="shot"><strong>Freunde, Feed &amp; Gruppen</strong><span>Screenshot-Platzhalter 3</span></div>
        <div class="shot"><strong>Profil, Erfolge &amp; Hydrations-Bonus</strong><span>Screenshot-Platzhalter 4</span></div>
      </div>
    </section>

    <aside class="notice" aria-label="Verantwortungsvoller Umgang">
      <h3>Ab 18 Jahren · Trink verantwortungsvoll</h3>
      <p>
        TrinkDuell richtet sich ausschließlich an Erwachsene ab 18 Jahren. Kein Punktestand ist es wert,
        dass jemand zu Schaden kommt — fahre niemals unter Alkoholeinfluss und achte auf deine Freunde.
        Kostenlose, anonyme Informationen und Hilfe bietet die BZgA unter
        <a href="${escapeHtml(HELP_LIMIT_URL)}" rel="noopener noreferrer" target="_blank">kenn-dein-limit.de</a>
        sowie die Sucht &amp; Drogen Hotline (${escapeHtml(HELP_HOTLINE)}).
      </p>
    </aside>
  `;

  return renderLayout({
    title: "Partyspiele & Freunde (18+)",
    description:
      "TrinkDuell — soziale Partyspiele, Gruppen, Events und Getränke-Tracker mit Hydrations-Bonus für Erwachsene ab 18 Jahren.",
    activePath: "/",
    content,
  });
}

function renderSupportPage() {
  const faqHtml = FAQ_ITEMS.map(
    (item) => `<details class="faq">
      <summary>${escapeHtml(item.frage)}</summary>
      ${renderParagraphs(item.antwort)}
    </details>`
  ).join("\n");

  const content = `
    <span class="pill">Hilfe &amp; Kontakt</span>
    <h1>Support</h1>
    <p class="lead">
      Fragen, Feedback oder ein Problem in der App? Schreib uns direkt per E-Mail — wir helfen dir gerne weiter.
    </p>

    <section class="section" style="margin-top: 24px;">
      <h2>Direkter Kontakt</h2>
      <p>
        E-Mail: <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}"><strong>${escapeHtml(SUPPORT_EMAIL)}</strong></a><br>
        Bei Fehlermeldungen hilft eine kurze Beschreibung, was du getan hast und welches Gerät/System du nutzt.
      </p>
      <p>
        Meldungen über unangemessene Inhalte oder Nutzer kannst du jederzeit direkt in der App absenden oder an
        <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}">${escapeHtml(SUPPORT_EMAIL)}</a> schicken.
      </p>
    </section>

    <section style="margin-top: 28px;">
      <h2>Häufige Fragen (FAQ)</h2>
      ${faqHtml}
    </section>

    <aside class="notice">
      <h3>Trink verantwortungsvoll</h3>
      <p>
        Hilfe und anonyme Beratung zum Umgang mit Alkohol findest du unter
        <a href="${escapeHtml(HELP_LIMIT_URL)}" rel="noopener noreferrer" target="_blank">kenn-dein-limit.de</a>
        oder telefonisch bei der Sucht &amp; Drogen Hotline (${escapeHtml(HELP_HOTLINE)}).
      </p>
    </aside>
  `;

  return renderLayout({
    title: "Support & FAQ",
    description: "Hilfe, häufige Fragen und Support-Kontakt für TrinkDuell.",
    activePath: "/support",
    content,
  });
}

function renderDeleteAccountPage() {
  const mailSubject = encodeURIComponent("Kontolöschung TrinkDuell");
  const mailBody = encodeURIComponent(
    "Hallo TrinkDuell-Support,\n\nbitte löscht mein TrinkDuell-Konto dauerhaft.\n\nBenutzername: \nRegistrierte E-Mail-Adresse: \n\nVielen Dank!"
  );

  const content = `
    <span class="pill">Konto &amp; Daten</span>
    <h1>TrinkDuell-Konto löschen</h1>
    <p class="lead">
      Du kannst dein Konto jederzeit sofort selbst in der App löschen oder die Löschung hier per E-Mail beantragen,
      wenn du keinen Zugriff mehr auf die App hast.
    </p>

    <section class="section" style="margin-top: 24px;">
      <h2>Option 1: Sofort in der App löschen (empfohlen)</h2>
      <ol class="steps">
        <li>Öffne TrinkDuell (iOS, Android oder unter <a href="https://webapp.trinkduell.com">webapp.trinkduell.com</a>) und melde dich an.</li>
        <li>Öffne das <strong>Menü</strong> (oben links) und tippe auf <strong>Einstellungen</strong>.</li>
        <li>Scrolle ganz nach unten zum Bereich <strong>Gefahrenzone</strong>.</li>
        <li>Tippe auf <strong>„Konto endgültig löschen“</strong> und bestätige die Rückfrage.</li>
      </ol>
      <p>Die Löschung wird unmittelbar durchgeführt und kann nicht rückgängig gemacht werden.</p>
    </section>

    <section class="section">
      <h2>Option 2: Löschung ohne App-Zugang beantragen</h2>
      <p>
        Falls du dein Gerät gewechselt hast oder die App bereits deinstalliert wurde, sende uns einfach eine kurze
        E-Mail von deiner registrierten E-Mail-Adresse an
        <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}"><strong>${escapeHtml(SUPPORT_EMAIL)}</strong></a>
        mit deinem Benutzernamen. Wir prüfen die Zuordnung und löschen dein Konto innerhalb der gesetzlichen Frist
        (in der Regel binnen weniger Tage, spätestens nach 30 Tagen).
      </p>
      <div class="badge-row" style="margin-bottom: 0;">
        <a class="btn btn-primary" href="mailto:${escapeHtml(SUPPORT_EMAIL)}?subject=${mailSubject}&amp;body=${mailBody}">
          Löschung per E-Mail anfragen
        </a>
      </div>
    </section>

    <section class="section">
      <h2>Welche Daten werden gelöscht?</h2>
      <p>
        • <strong>Sofort &amp; endgültig gelöscht:</strong> Benutzerprofil (Name, E-Mail, Passwort-Hash), alle Getränke-Logs inkl. optionaler Standortdaten, Punkte/Level/Erfolge, Feed-Beiträge, Reaktionen, Direkt- und Gruppenchat-Nachrichten, Freundschaften, Push-Token sowie sämtliche von dir hochgeladenen Bilder (Profilbilder und Beweisfotos in Cloudflare R2).
      </p>
      <p>
        • <strong>Kurzfristige Aufbewahrung:</strong> Meldungsauszüge zur Missbrauchsabwehr bleiben im erforderlichen Umfang erhalten; automatisierte Sicherheitskopien der Datenbank laufen nach kurzer Aufbewahrungsfrist automatisch ab und werden überschrieben.
      </p>
    </section>
  `;

  return renderLayout({
    title: "Konto löschen",
    description: "Anleitung zur vollständigen Löschung deines TrinkDuell-Kontos und aller zugehörigen Daten.",
    activePath: "/konto-loeschen",
    content,
  });
}

function renderNotFoundPage() {
  const content = `
    <span class="pill">404</span>
    <h1>Seite nicht gefunden</h1>
    <p class="lead">Diese Adresse gibt es bei TrinkDuell nicht.</p>
    <div class="badge-row">
      <a class="btn btn-primary" href="/">Zur Startseite</a>
      <a class="btn" href="/support">Zum Support</a>
    </div>
  `;
  return renderLayout({
    title: "Nicht gefunden",
    description: "Seite nicht gefunden.",
    activePath: "",
    content,
  });
}

function writePage(relPath, html) {
  const fullPath = path.join(DIST, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, html, "utf8");
}

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  writePage("index.html", renderHomePage());
  writePage(
    "datenschutz/index.html",
    renderLegalPage({
      title: "Datenschutzerklärung",
      subtitle: "DSGVO · Datenschutz",
      description: "Datenschutzerklärung der TrinkDuell-App und -Website.",
      activePath: "/datenschutz",
      sections: PRIVACY_SECTIONS,
    })
  );
  writePage(
    "agb/index.html",
    renderLegalPage({
      title: "Nutzungsbedingungen",
      subtitle: "AGB · Community-Regeln",
      description: "Nutzungsbedingungen und Null-Toleranz-Regeln von TrinkDuell.",
      activePath: "/agb",
      sections: TERMS_SECTIONS,
    })
  );
  writePage(
    "impressum/index.html",
    renderLegalPage({
      title: "Impressum",
      subtitle: "§ 5 DDG",
      description: "Impressum und Anbieterkennzeichnung von TrinkDuell.",
      activePath: "/impressum",
      sections: IMPRINT_SECTIONS,
    })
  );
  writePage("support/index.html", renderSupportPage());
  writePage("konto-loeschen/index.html", renderDeleteAccountPage());
  writePage("404.html", renderNotFoundPage());

  // Sicherheits-Header (ohne Tracking-Cookies)
  writePage(
    "_headers",
    [
      "/*",
      "  X-Content-Type-Options: nosniff",
      "  X-Frame-Options: DENY",
      "  Referrer-Policy: strict-origin-when-cross-origin",
      "  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
      "",
    ].join("\n")
  );

  fs.copyFileSync(path.join(ROOT, "assets/brand/icon.svg"), path.join(DIST, "icon.svg"));
  fs.copyFileSync(path.join(ROOT, "assets/images/favicon.png"), path.join(DIST, "favicon.png"));

  console.log(`[site] Statische Website erfolgreich nach ${path.relative(ROOT, DIST)} gebaut.`);
}

build();
