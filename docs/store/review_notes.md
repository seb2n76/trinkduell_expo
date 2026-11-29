# Review-Notizen für App Store Connect & Google Play

Diese Vorlage ist für das Feld **„App Review Information → Notes“** (Apple App Store Connect) sowie **„App access“** (Google Play Console) bestimmt. Vor der Einreichung den Demo-Zugang durch ein echtes, vom Betreiber angelegtes Konto ersetzen.

---

## Demo-Zugang (vor Einreichung ausfüllen!)

- **Benutzername / E-Mail:** `[DEMO-KONTO-EMAIL EINTRAGEN, z. B. review@trinkduell.com]`
- **Passwort:** `[SICHERES DEMO-PASSWORT EINTRAGEN]`
- **Vorbereitung durch Betreiber:** Konto vor der Einreichung registrieren, 2–3 harmlose Beispiel-Einträge (inkl. Wasser & einem alkoholfreien Getränk) sowie 1 Beispiel-Gruppe anlegen, damit die App direkt mit sinnvollem Inhalt erscheint.

---

## Textvorlage für Apple App Review (Englisch, direkt kopierbar)

```
Thank you for reviewing TrinkDuell!

1. Purpose & Responsible Drinking Framework (Guideline 1.4.3):
TrinkDuell is a social party-game and friends app for adults (18+). The app does NOT encourage excessive, binge, or fast alcohol consumption:
- Mandatory 18+ age gate on first launch before registration or login, plus an explicit 18+ & Terms confirmation checkbox on the registration screen.
- Non-alcoholic drinks and water count equally across logging, rankings, and achievements.
- Built-in hydration bonus ("Kater-Schutz"): logging water grants +25% bonus XP, and dedicated achievements ("Driver of the Night", "Hydro-Homie") reward alcohol-free and responsible participation.
- Every party game rule and card explicitly provides a voluntary non-drinking alternative (or water).
- Responsible drinking notice and direct link to official German addiction prevention resources (BZgA "Kenn dein Limit", kenn-dein-limit.de) are placed visibly in Help and Settings.

2. User-Generated Content & Safety (Guideline 1.2):
- Terms of Service explicitly enforce a zero-tolerance policy for objectionable content and abusive users, accepted via mandatory checkbox during sign-up.
- Every user profile and feed post includes in-app Report and Block actions.
- Blocking a user immediately hides all of their posts, messages, map pins, and profile from the blocking user and removes any friendship.
- Reports are reviewed by moderators (and can also be sent to support@trinkduell.com); offending content is removed and violating accounts are banned within 24 hours.

3. Account Deletion (Guideline 5.1.1(v)):
- Users can permanently delete their own account and all associated data (including uploaded images) directly in-app: Menu (top left) -> Einstellungen -> Gefahrenzone -> "Konto endgültig löschen".
- Web deletion instructions & request option are also available at https://trinkduell.com/konto-loeschen.

4. How to test core features without additional friends:
- Sign in with the demo account above (after confirming the 18+ age gate).
- Dashboard tab: Log a drink (e.g. Water / Alkoholfrei or Bier) via Quick Picks or category cards; observe the hydration badge and instant log deletion.
- Games tab ("Spiele"): Start any local party game ("Ich hab noch nie", "Wer würde eher", "Wortbombe", "Busfahrer", "Wahrheit oder Pflicht", "Skull") or create a live Story-RPG room ("Der Verrat am Königshof") with a room code.
- Feed & Scoreboard tabs: View activity, create a status post (optionally with a proof photo), and toggle reactions.
- Menu -> Einstellungen -> Standort: Location tracking is OFF by default and only requested if the user explicitly switches it on.
- Menu -> Hilfe & Feedback: FAQ, support contact (support@trinkduell.com), legal documents, and BZgA responsible-drinking link.

5. Permissions used:
- Camera: Barcode scanner for drinks, taking a profile picture or proof photo.
- Photo Library: Selecting an existing profile picture or proof photo (EXIF/GPS stripped client-side before upload).
- Location (When In Use only): Optional and OFF by default; only stores coordinates for drink logs if the user explicitly opts in, visible solely to confirmed friends and group members.
```
