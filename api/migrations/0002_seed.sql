-- Eingebauter Getraenkekatalog (created_by = NULL -> unloeschbar).
-- Zwei Eintraege stehen mit hidden = 1: Dubletten aus der Zusammenlegung vom
-- 18.08.2026 ("Helles Bier" ~ "Helles", "Pils 0,33" ~ "Pils"). Sie bleiben
-- fuer alte Referenzen aufloesbar, tauchen aber nicht mehr in der Auswahl auf.

INSERT OR IGNORE INTO drinks (id, name, category, volume, abv, calories, created_by, ean, hidden) VALUES
  ('drink-beer-500', 'Helles Bier', 'Bier', 500, 5.0, 215, NULL, NULL, 1),
  ('drink-beer-330', 'Pils', 'Bier', 330, 4.9, 140, NULL, NULL, 0),
  ('drink-shot', 'Schnaps-Shot', 'Schnaps', 20, 40.0, 50, NULL, NULL, 0),
  ('drink-wine-red', 'Rotwein', 'Wein', 150, 12.5, 125, NULL, NULL, 0),
  ('drink-sekt', 'Sekt', 'Sekt', 100, 11.5, 85, NULL, NULL, 0),
  ('drink-aperol', 'Aperol Spritz', 'Mischgetränk', 200, 11.0, 180, NULL, NULL, 0),
  ('drink-cola', 'Fritz-Kola', 'Alkoholfrei', 330, 0.0, 139, NULL, NULL, 0),
  ('drink-sip-beer', 'Schluck Bier', 'Bier', 30, 5.0, 13, NULL, NULL, 0),
  ('drink-sip-wine', 'Schluck Wein/Sekt', 'Wein', 20, 12.0, 16, NULL, NULL, 0),
  ('drink-sip-mix', 'Schluck Mischgetränk', 'Mischgetränk', 30, 10.0, 20, NULL, NULL, 0),
  ('drink-sip-water', 'Zwischenwasser', 'Alkoholfrei', 30, 0.0, 0, NULL, NULL, 0),
  ('drink-beer-helles', 'Helles', 'Bier', 500, 4.9, 215, NULL, NULL, 0),
  ('drink-beer-pils', 'Pils 0,33', 'Bier', 330, 4.8, 140, NULL, NULL, 1),
  ('drink-beer-export', 'Export', 'Bier', 500, 5.2, 225, NULL, NULL, 0),
  ('drink-beer-weizen', 'Weizen', 'Bier', 500, 5.4, 240, NULL, NULL, 0),
  ('drink-wine-white', 'Weißwein', 'Wein', 200, 12.0, 160, NULL, NULL, 0),
  ('drink-wine-red-200', 'Rotwein 0,2', 'Wein', 200, 13.0, 170, NULL, NULL, 0),
  ('drink-wine-schoerle', 'Weinschorle', 'Wein', 250, 6.0, 110, NULL, NULL, 0),
  ('drink-sekt-prosecco', 'Prosecco', 'Sekt', 100, 11.0, 80, NULL, NULL, 0),
  ('drink-cocktail-aperol', 'Aperol Spritz 0,3', 'Mischgetränk', 300, 11.0, 270, NULL, NULL, 0),
  ('drink-cocktail-gin', 'Gin Tonic', 'Mischgetränk', 300, 12.0, 290, NULL, NULL, 0),
  ('drink-cocktail-wodka', 'Wodka Energy', 'Mischgetränk', 300, 10.0, 300, NULL, NULL, 0),
  ('drink-cocktail-mojito', 'Mojito', 'Mischgetränk', 300, 12.0, 320, NULL, NULL, 0),
  ('drink-water-glass', 'Wasser', 'Alkoholfrei', 400, 0.0, 0, NULL, NULL, 0),
  ('drink-water-soft', 'Softdrink', 'Alkoholfrei', 330, 0.0, 140, NULL, NULL, 0);
