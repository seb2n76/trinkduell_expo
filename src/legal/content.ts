/**
 * Gemeinsame Quelle fuer alle Rechtstexte und Support-Infos von TrinkDuell.
 *
 * Wird sowohl von den App-Screens (`src/app/legal/*.tsx`, `src/app/help.tsx`)
 * als auch vom Build-Skript der statischen Landingpage (`site/build.mjs`)
 * eingelesen, damit App und Website (trinkduell.com) garantiert denselben
 * Wortlaut ausliefern.
 *
 * WICHTIG: Die Texte sind vollstaendig ausformuliert, ersetzen aber keine
 * anwaltliche Pruefung. Der Entwurfs-Hinweis im jeweiligen Stand-Abschnitt
 * darf erst entfernt werden, wenn der Betreiber die rechtliche Freigabe
 * bestaetigt hat.
 */

export const SUPPORT_EMAIL = "support@trinkduell.com";
export const WEBSITE_URL = "https://trinkduell.com";
export const HELP_LIMIT_URL = "https://www.kenn-dein-limit.de";
export const HELP_HOTLINE = "01806 313031";

export interface LegalSection {
  title: string;
  body: string;
}

export interface FaqItem {
  frage: string;
  antwort: string;
}

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "1. Verantwortlicher",
    body:
      "Verantwortlich für die Datenverarbeitung im Sinne der Datenschutz-Grundverordnung (DSGVO) ist:\n\n" +
      "Sebastian Scheck\n" +
      "Hinter den Gärten 4\n" +
      "76448 Durmersheim\n" +
      "Deutschland\n\n" +
      `E-Mail: ${SUPPORT_EMAIL}\n` +
      "Telefon: +49 172 9214233",
  },
  {
    title: "2. Welche Daten wir verarbeiten",
    body:
      "• Konto & Anmeldung: Benutzername, E-Mail-Adresse, Passwort (ausschließlich als PBKDF2-SHA256-Hash mit individuellem Salt gespeichert, niemals im Klartext) sowie dein Sitzungstoken (JWT, lokal auf deinem Gerät gespeichert).\n\n" +
      "• Getränke-Logs & Spielstand: Von dir eingetragene Getränke (Art, Menge, Alkoholgehalt, Zeitpunkt), berechnete Punkte, Level, Rang, Erfolge und Spielstände in Partyspielen/Duellen.\n\n" +
      "• Optionaler Standort: TrinkDuell kann zu einem Getränke-Eintrag GPS-Koordinaten speichern, damit du deinen Verlauf auf der Karte siehst. Die Standorterfassung ist standardmäßig AUS. Unter Menü → Einstellungen → Standort wählst du zwischen „Automatisch“ (jeder Eintrag speichert den Ort), „Nur bei Check-in“ (nur auf ausdrücklichen Abruf) und „Aus“ (keine Standortdaten). Du kannst die Einstellung jederzeit ändern und die Systemberechtigung auf deinem Gerät widerrufen.\n\n" +
      "• Hochgeladene Fotos (Profilbild & Beweisfotos): Wenn du ein Bild auswählst oder aufnimmst, verkleinert und kodiert die App es vor dem Upload neu, sodass EXIF- und GPS-Metadaten noch auf deinem Gerät entfernt werden.\n\n" +
      "• Soziale Inhalte & Chat: Freundschaften, Gruppen, Events, Quests, Feed-Beiträge, Reaktionen sowie Direkt- und Gruppenchat-Nachrichten.\n\n" +
      "• Push-Benachrichtigungen: In der installierten App speichern wir auf Wunsch dein gerätebezogenes Expo-Push-Token, um dich über Freundschaftsanfragen, Nachrichten oder Duelle zu informieren.\n\n" +
      "• Sicherheit & Moderation: Meldungen über unangemessene Inhalte (inkl. eines Textauszugs des gemeldeten Inhalts), deine Blockierliste, kurzlebige Zähler zur Missbrauchsabwehr (Rate Limiting) sowie technisch bedingte Zugriffs- und Fehlerprotokolle bei unserem Hosting-Anbieter Cloudflare.",
  },
  {
    title: "3. Sichtbarkeit von Standort und Inhalten",
    body:
      "Deine gespeicherten Standorte sind ausschließlich für bestätigte Freunde sowie Mitglieder deiner Gruppen sichtbar — niemals für Fremde. Im regulären Getränke-Verlauf (/logs) werden keine Koordinaten an andere Nutzer ausgeliefert.\n\n" +
      "Deine E-Mail-Adresse ist nur für dich selbst sichtbar und wird niemals in Nutzerlisten, Profilen oder Suchergebnissen angezeigt. Blockierst du eine Person, seht ihr euch gegenseitig nirgends mehr (Feed, Karte, Rangliste, Chat, Suche).",
  },
  {
    title: "4. Zwecke und Rechtsgrundlagen",
    body:
      "• Bereitstellung der App-Funktionen (Konto, Logs, Spiele, Freunde, Gruppen, Chat, Feed): Vertragserfüllung nach Art. 6 Abs. 1 lit. b DSGVO.\n" +
      "• Optionaler Standort und Push-Benachrichtigungen: deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO, jederzeit mit Wirkung für die Zukunft widerrufbar.\n" +
      "• Betriebssicherheit, Rate Limiting, Missbrauchs- und Spam-Abwehr sowie Moderation von Meldungen: berechtigtes Interesse nach Art. 6 Abs. 1 lit. f DSGVO.\n\n" +
      "Wir verkaufen deine Daten nicht, zeigen keine personalisierte Werbung und binden keine Werbe- oder Tracking-SDKs Dritter ein.",
  },
  {
    title: "5. Empfänger & Auftragsverarbeiter",
    body:
      "• Cloudflare (Cloudflare, Inc. / Cloudflare Germany GmbH): Betrieb der API (Cloudflare Workers), aktiver Spielräume (Durable Objects), der Datenbank (Cloudflare D1 mit aktivierter EU-Jurisdiktion — Speicherung innerhalb der EU), des Bildspeichers (Cloudflare R2) sowie der Web-Auslieferung und Server-Logs im Rahmen der Auftragsverarbeitung (AVV / DPA).\n\n" +
      "• Expo Push Service (650 Industries, Inc.) sowie Apple Push Notification Service (APNs) / Firebase Cloud Messaging (FCM): Zustellung von Push-Benachrichtigungen auf dein Gerät. Übermittelt werden ausschließlich dein Push-Token und der jeweilige Benachrichtigungstext.\n\n" +
      "• E-Mail-Versand (Resend bzw. Cloudflare Email Sending): Bei Nutzung von „Passwort vergessen“ wird deine E-Mail-Adresse zum Versand des einmaligen Bestätigungscodes an den konfigurierten E-Mail-Dienst übermittelt.\n\n" +
      "• OpenStreetMap / CARTO (Kartenkacheln): Wenn du die Kartenansicht öffnest, lädt dein Gerät Kartenkacheln („Dark Matter“) von CARTO/OSM. Dabei wird technisch bedingt deine IP-Adresse an den Kachelanbieter übertragen; deine in TrinkDuell gespeicherten Standortpunkte werden nicht an CARTO oder OpenStreetMap gesendet.\n\n" +
      "Sofern einzelne Dienstleister Daten in den USA verarbeiten, erfolgt dies auf Basis geeigneter Garantien (EU-US Data Privacy Framework bzw. EU-Standardvertragsklauseln).",
  },
  {
    title: "6. Speicherdauer & Kontolöschung",
    body:
      "Wir speichern deine Kontodaten, solange dein Konto besteht. Kurzlebige Sicherheitsdaten (Rate-Limit-Zähler, abgelaufene Passwort-Reset-Codes, verwaiste Bilddateien) werden automatisch regelmäßig gelöscht.\n\n" +
      "Du kannst dein Konto jederzeit direkt in der App unwiderruflich löschen (Menü → Einstellungen → Gefahrenzone → „Konto endgültig löschen“). Wenn du keinen Zugriff mehr auf die App hast, kannst du die Löschung über unsere Webseite unter " +
      `${WEBSITE_URL}/konto-loeschen oder per E-Mail an ${SUPPORT_EMAIL} beantragen.\n\n` +
      "Bei der Kontolöschung werden Profil, Getränke-Einträge, Beiträge, hochgeladene Bilder in R2, Duelle, Nachrichten, Push-Token und Freundschaften dauerhaft entfernt. Gesetzliche Aufbewahrungspflichten sowie Meldungsprotokolle zur Missbrauchsabwehr bleiben im erforderlichen Umfang unberührt; automatisierte Sicherheitskopien laufen nach kurzer Aufbewahrungsfrist automatisch ab.",
  },
  {
    title: "7. Deine Rechte nach DSGVO & Aufsichtsbehörde",
    body:
      "Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20), Widerspruch (Art. 21) sowie auf Widerruf erteilter Einwilligungen (Art. 7 Abs. 3).\n\n" +
      "Zudem hast du das Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren (Art. 77 DSGVO). Zuständig am Sitz des Betreibers ist u. a.:\n" +
      "Der Landesbeauftragte für den Datenschutz und die Informationsfreiheit Baden-Württemberg, Lautenschlagerstraße 20, 70173 Stuttgart (https://www.baden-wuerttemberg.datenschutz.de).",
  },
  {
    title: "8. Kontakt",
    body:
      "Bei Fragen zum Datenschutz oder zur Ausübung deiner Rechte wende dich an:\n\n" +
      `${SUPPORT_EMAIL}\n\n` +
      "Wir antworten auf Auskunfts- und Löschanfragen innerhalb eines Monats (Art. 12 Abs. 3 DSGVO).",
  },
  {
    title: "Stand",
    body:
      "Stand: November 2026 (Entwurf — abschließende anwaltliche Prüfung vor öffentlicher Store-Freigabe vorbehalten).",
  },
];

export const TERMS_SECTIONS: LegalSection[] = [
  {
    title: "0. Anbieter",
    body:
      "Anbieter und Vertragspartner ist:\n\n" +
      "Sebastian Scheck\n" +
      "Hinter den Gärten 4\n" +
      "76448 Durmersheim\n" +
      "Deutschland\n\n" +
      `E-Mail: ${SUPPORT_EMAIL}\n\n` +
      "Die vollständigen Anbieterangaben findest du im Impressum (Einstellungen → Impressum bzw. " +
      `${WEBSITE_URL}/impressum).`,
  },
  {
    title: "1. Zweck der App",
    body:
      "TrinkDuell ist eine Unterhaltungs-App für Freunde zum gemeinsamen Spielen (Partyspiele, Duelle, Gruppen-Quests) und spielerischen Festhalten von Getränken — inklusive alkoholfreier Getränke und Hydrations-Bonus. Sie ersetzt keine medizinische Beratung und ist kein Werkzeug zur Blutalkoholberechnung; angezeigte Werte sind grobe Schätzungen und nicht für sicherheitsrelevante Entscheidungen (z. B. Fahrtauglichkeit) geeignet.",
  },
  {
    title: "2. Altersvoraussetzung (18+)",
    body:
      "Die Nutzung von TrinkDuell ist ausschließlich Personen ab 18 Jahren gestattet. Mit der Altersbestätigung und Registrierung versicherst du, dass du mindestens 18 Jahre alt bist.",
  },
  {
    title: "3. Verantwortungsvoller Umgang mit Alkohol",
    body:
      "TrinkDuell fördert das gemeinsame Spiel mit Freunden — nicht übermäßigen oder gesundheitsschädlichen Alkoholkonsum. In jedem Spiel gibt es eine gleichwertige Alternative zum Trinken, und Wasser sowie alkoholfreie Getränke zählen gleichwertig mit.\n\n" +
      "Kenne deine eigenen Grenzen und die deiner Mitspieler:innen. Trinke niemals, wenn du anschließend ein Fahrzeug führen musst, schwanger bist oder aus gesundheitlichen Gründen auf Alkohol verzichten solltest. Kostenlose, anonyme Hilfe und Informationen findest du unter „Kenn dein Limit“ (" +
      `${HELP_LIMIT_URL}) sowie bei der Bundesweiten Sucht & Drogen Hotline (${HELP_HOTLINE}).`,
  },
  {
    title: "4. Registrierung & Konto",
    body:
      "Du bist für die Richtigkeit deiner Angaben und die Geheimhaltung deines Passworts verantwortlich. Ein Konto ist persönlich und nicht übertragbar. Du kannst dein Konto jederzeit in der App unter Menü → Einstellungen → Gefahrenzone → „Konto endgültig löschen“ oder über " +
      `${WEBSITE_URL}/konto-loeschen dauerhaft entfernen.`,
  },
  {
    title: "5. Nutzerinhalte & Null-Toleranz-Regel",
    body:
      "Für anstößige Inhalte und missbräuchliches Verhalten gilt in TrinkDuell eine strikte Null-Toleranz-Richtlinie. Beiträge, Fotos, Profilangaben, Benutzernamen, Spielraum-Eingaben und Chat-Nachrichten dürfen keine rechtswidrigen, hasserfüllten, beleidigenden, belästigenden, diskriminierenden, pornografischen, gewaltverherrlichenden oder sonstig anstößigen Inhalte enthalten.\n\n" +
      "Nutzer können unangemessene Inhalte und Profile jederzeit direkt in der App melden sowie andere Nutzer blockieren (blockierte Personen und ihre Inhalte werden für dich sofort ausgeblendet). Gemeldete Inhalte werden zeitnah (in der Regel innerhalb von 24 Stunden) geprüft. Verstöße führen zur sofortigen Entfernung der Inhalte und zur dauerhaften Sperrung des betreffenden Kontos. Kontakt für Meldungen außerhalb der App: " +
      `${SUPPORT_EMAIL}.`,
  },
  {
    title: "6. Haftungsausschluss",
    body:
      "Die Nutzung der App erfolgt auf eigene Verantwortung. Für Schäden, die aus dem Konsum von Alkohol oder aus Entscheidungen resultieren, die auf Basis von in der App angezeigten Werten getroffen werden, wird keine Haftung übernommen, soweit gesetzlich zulässig.",
  },
  {
    title: "7. Änderungen",
    body:
      "Diese Nutzungsbedingungen können angepasst werden, z. B. wenn neue Funktionen hinzukommen oder rechtliche Vorgaben sich ändern. Über wesentliche Änderungen wirst du in der App informiert.",
  },
  {
    title: "8. Anwendbares Recht",
    body: "Es gilt das Recht der Bundesrepublik Deutschland unter Ausschluss des UN-Kaufrechts. Zwingende Verbraucherschutzvorschriften deines Wohnsitzstaates bleiben unberührt.",
  },
  {
    title: "Stand",
    body:
      "Stand: November 2026 (Entwurf — abschließende anwaltliche Prüfung vor öffentlicher Store-Freigabe vorbehalten).",
  },
];

export const IMPRINT_SECTIONS: LegalSection[] = [
  {
    title: "Angaben gemäß § 5 DDG",
    body:
      "Sebastian Scheck\n" +
      "Hinter den Gärten 4\n" +
      "76448 Durmersheim\n" +
      "Deutschland",
  },
  {
    title: "Kontakt",
    body: `E-Mail: ${SUPPORT_EMAIL}\nTelefon: +49 172 9214233`,
  },
  {
    title: "Verantwortlich für den Inhalt",
    body:
      "Sebastian Scheck, Anschrift wie oben.\n\n" +
      "TrinkDuell ist ein privat betriebenes Projekt. Es steht in keiner Verbindung zu Herstellern der in der App genannten Getränke oder Marken.",
  },
  {
    title: "Verbraucherstreitbeilegung (§ 36 VSBG)",
    body:
      "Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.",
  },
  {
    title: "Haftung für Inhalte",
    body:
      "Als Diensteanbieter sind wir für eigene Inhalte nach den allgemeinen Gesetzen verantwortlich. Wir sind jedoch nicht verpflichtet, übermittelte oder gespeicherte fremde Informationen zu überwachen oder nach Umständen zu forschen, die auf eine rechtswidrige Tätigkeit hinweisen.\n\n" +
      "Inhalte, die Nutzerinnen und Nutzer selbst einstellen (Beiträge, Fotos, Chat-Nachrichten, Profilangaben), sind fremde Inhalte. Sobald uns eine konkrete Rechtsverletzung bekannt wird, entfernen wir die betroffenen Inhalte umgehend. Meldungen sind direkt in der App (Melde-Funktion an jedem Beitrag und Profil) oder per E-Mail an " +
      `${SUPPORT_EMAIL} möglich.`,
  },
  {
    title: "Urheberrecht",
    body:
      "Die durch den Betreiber erstellten Inhalte und Werke unterliegen dem deutschen Urheberrecht. Beiträge Dritter bleiben deren Urheberrecht unterworfen.\n\n" +
      "Eine Übersicht der verwendeten freien Software findest du in der App unter Einstellungen → Lizenzen & Open Source.",
  },
  {
    title: "Altersfreigabe & Verantwortung",
    body:
      "TrinkDuell richtet sich ausschließlich an Personen ab 18 Jahren. Die App fordert nicht zum Alkoholkonsum auf: In allen Spielen ist Trinken freiwillig, es gibt immer eine gleichwertige Alternative, und alkoholfreie Getränke sowie Wasser zählen ebenso.",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    frage: "Wie füge ich Freunde hinzu?",
    antwort:
      "Menü → Freunde → Reiter „Freunde“. Gib oben den Namen ein, unter dem sich die Person registriert hat. " +
      "Die Suche findet nur exakte Schreibweisen — ein Tippfehler sieht aus wie „nicht vorhanden“. " +
      "Die Anfrage muss die andere Person annehmen, dann seht ihr gegenseitig Aktivitäten und Standorte.",
  },
  {
    frage: "Was ist der Unterschied zwischen Gruppe und Event?",
    antwort:
      "Eine Gruppe ist dauerhaft: Stammtisch, Festival-Crew, WG. Sie hat einen Chat, Mitglieder und Quests.\n\n" +
      "Ein Event ist ein einzelner Abend mit festem Ende (4 bis 168 Stunden). Danach läuft es von selbst aus. " +
      "Beides betritt man über einen Einladungscode — durchsuchen lassen sich weder Gruppen noch Events, das ist Absicht.",
  },
  {
    frage: "Warum findet mich niemand über die Suche?",
    antwort:
      "Gesucht wird nach dem Benutzernamen aus der Registrierung, nicht nach der E-Mail-Adresse. " +
      "Wer dich blockiert hat, findet dich ebenfalls nicht — und du ihn nicht.",
  },
  {
    frage: "Wer sieht meinen Standort?",
    antwort:
      "Nur deine Freunde und die Mitglieder deiner Gruppen — niemals Fremde. " +
      "Standardmäßig ist die Standorterfassung AUS.\n\n" +
      "Unter Einstellungen → Standort hast du drei Möglichkeiten: „Automatisch“ (jedes geloggte Getränk " +
      "speichert den Ort), „Nur bei Check-in“ (nur wenn du es ausdrücklich auslöst) und „Aus“ (es werden " +
      "keine Standortdaten erhoben). Zusätzlich kannst du die Berechtigung jederzeit in den " +
      "Systemeinstellungen deines Geräts widerrufen.",
  },
  {
    frage: "Im Browser funktioniert der Standort nicht.",
    antwort:
      "Browser geben Standortdaten nur über eine gesicherte HTTPS-Verbindung heraus. " +
      "In der installierten App funktioniert es normal. Push-Benachrichtigungen sind aus demselben " +
      "Grund im Browser eingeschränkt.",
  },
  {
    frage: "Wie melde oder blockiere ich jemanden?",
    antwort:
      "Freunde → das Drei-Punkte-Menü neben der Person oder an einem Beitrag im Feed. Dort kannst du Personen " +
      "melden oder blockieren.\n\n" +
      "Blockieren wirkt sofort: Ihr seht euch danach gegenseitig nirgends mehr — weder im Feed, auf der Karte " +
      "noch in der Rangliste. Eine bestehende Freundschaft wird aufgelöst. Rückgängig machen kannst du das " +
      "unter Einstellungen → Blockierte Nutzer.",
  },
  {
    frage: "Ich habe ein Getränk falsch eingetragen.",
    antwort:
      "Auf dem Dashboard lassen sich die letzten Einträge direkt löschen. Den vollständigen Verlauf " +
      "findest du unter Menü → Profil ganz unten; auch dort ist jeder Eintrag einzeln löschbar. " +
      "Punkte und Level werden dabei neu berechnet.",
  },
  {
    frage: "Ich habe mein Passwort vergessen.",
    antwort:
      "Auf dem Anmeldebildschirm über „Passwort vergessen“. Du bekommst einen Code per E-Mail an die " +
      "Adresse, mit der du dich registriert hast.\n\n" +
      "Wenn du eingeloggt bist und es nur ändern willst: Einstellungen → Passwort ändern. " +
      "Achtung, das meldet alle anderen Geräte ab.",
  },
  {
    frage: "Wie lösche ich mein Konto?",
    antwort:
      "Einstellungen → ganz unten unter „Gefahrenzone“ → „Konto endgültig löschen“. Die Löschung entfernt " +
      "Statistiken, hochgeladene Bilder, Freundschaften und Nachrichten unwiderruflich. Ohne App-Zugang " +
      `kannst du die Löschung auch unter ${WEBSITE_URL}/konto-loeschen beantragen.`,
  },
];
