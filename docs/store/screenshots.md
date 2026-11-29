# Store-Screenshots – Leitfaden & Anforderungen

Die Screenshots erstellt der Betreiber selbst auf einem echten Gerät oder Simulator. Dieser Leitfaden stellt sicher, dass die Bilder **beiden Stores formal genügen** und **Apple-Richtlinie 1.4.3** (verantwortungsvoller Rahmen) sichtbar unterstützen.

---

## 1. Geforderte Größen

### Apple App Store Connect (iOS – `supportsTablet: false`, nur iPhone nötig!)

| Pflicht-Slot | Gerät / Display | Auflösung (Hochformat) | Anzahl |
|---|---|---|---|
| **iPhone 6,9" (Pflicht)** | iPhone 16 Pro Max / 15 Pro Max | `1320 × 2868 px` (oder `1290 × 2796 px`) | 3–10 (empfohlen: 6) |
| **iPhone 6,5" (optional, wenn 6,9" hochgeladen wird, skaliert Apple automatisch — bei Bedarf extra liefern)** | iPhone 14 Plus / 11 Pro Max | `1284 × 2778 px` (oder `1242 × 2688 px`) | 3–10 |

- Format: PNG oder JPEG (ohne Transparenz / Alpha-Kanal, RGB).

### Google Play Console (Android)

| Asset | Größe / Format | Pflicht |
|---|---|---|
| **App-Icon (Hi-Res)** | `512 × 512 px`, PNG (32-Bit) — bereits als `public/icon-512.png` im Repo | **Ja** |
| **Feature Graphic (Funktionsgrafik)** | `1024 × 500 px`, PNG/JPEG (ohne Transparenz) — Marken-Hintergrund `#020617` + Logo + Claim „Partyspiele & Abende mit Freunden (18+)“ | **Ja** |
| **Phone Screenshots** | `1080 × 1920 px` (9:16) oder aktuelles Phone-Format (Seitenverhältnis max. 2:1, min. 320 px, max. 3840 px, ≤ 8 MB) | **Ja** (mind. 2, empfohlen: 6) |

---

## 2. Empfohlene Screen-Reihenfolge (6 Screenshots)

**Wichtig für Apple 1.4.3:** Keine extremen Alkoholwerte, keine hohen Promille-Zahlen und keine provokanten Nutzernamen in den Screenshots zeigen! Immer ausgewogene Einträge (inkl. **Wasser / Kater-Schutz aktiv**) und freundliche Spiel-Szenen verwenden.

1. **Partyspiele-Übersicht (`Spiele`-Tab):** Zeigt die 8 Spiele inkl. Live-Story-RPGs (*Der Verrat am Königshof*, *Mord im Mitternachts-Express*, *Ich hab noch nie*, *Wer würde eher*, *Wortbombe*). → Stellt sofort klar: **Spiel & Gemeinschaft stehen im Mittelpunkt**.
2. **Live Story-RPG oder Partyspiel in Aktion:** Eine ansprechende Spielkarte aus *Ich hab noch nie* (Kategorie *Harmlos* oder *Party*) oder eine Entscheidungs-Szene im Story-RPG — idealerweise mit sichtbarem Hinweis „Wasser zählt genauso“.
3. **Dashboard mit aktivem Kater-Schutz (`Start`-Tab):** Kompakte Stats-Leiste mit **grünem Kater-Schutz-Abzeichen (Wasser-Bonus aktiv)**, 3 Schnellwahl-Kacheln (z. B. Wasser, Alkoholfrei, Helles) und Barcode-Scan-Knopf.
4. **Freunde, Gruppen & Events (`Freunde`-Screen):** Übersicht einer Beispiel-Gruppe („Spieleabend-Crew“) mit Einladungscode-Funktion und Gruppen-Quest (z. B. Wasser-Quest).
5. **Feed mit Reaktionen (`Feed`-Tab):** Zwei freundliche Status-Beiträge mit Reaktionen (Prost / Feuer / Wasser) — keine echten privaten Fotos fremder Personen ohne Einwilligung.
6. **Profil, Erfolge & Datenschutz (`Profil` oder `Einstellungen`):** Zeigt Erfolge wie *Driver of the Night*, *Hydro-Homie*, *Erster Spielabend* oder die transparenten Standort-Einstellungen („Standard: Aus“).

---

## 3. Checkliste vor dem Hochladen

- [ ] Keine echten persönlichen E-Mail-Adressen, Telefonnummern oder echte Wohnort-GPS-Pins auf der Karte sichtbar.
- [ ] Keine unvollständigen Platzhaltertexte oder „Beta“-Badges sichtbar.
- [ ] Saubere Statusleiste (voller Akku, gute Signalstärke, neutrale Uhrzeit z. B. `20:15` — im iOS-Simulator über `xcrun simctl status_bar booted override --time "20:15" --batteryState charged --batteryLevel 100`).
- [ ] Dark Mode (`#020617`) sieht auf den Markenfarben am stärksten aus und harmoniert mit dem App-Icon.
