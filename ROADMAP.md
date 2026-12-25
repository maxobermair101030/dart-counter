# Dart-Counter mit Autodart (nur iPhone-Kamera)

1. **Counter** (fertig): 301/501/701, Double Out, Legs/Sätze, Korrektur, Ansage
2. **Kamera und Kalibrierung** (gebaut, Test auf echtem iPhone offen): Livebild, 4 Punkte ausrichten, Raster prüfen, Warnung bei Bewegung, Bildschirm bleibt an
3. **Machbarkeitstest**: einen Dart per Bildvergleich erkennen, 100 Würfe auswerten (echte Scheibe nötig)
4. **Ganze Aufnahme**: 3 Darts, Herausziehen erkennen, automatischer Spielerwechsel
5. **KI-Modell**: Dartspitzen finden, trainiert mit gesammelten Bildern
6. **Extras**: Checkout-Vorschläge, Statistiken, Cricket, zweite Anzeige

Die Erkennung liefert Boardkoordinaten in mm an `scoreAt()` (`src/geometry.ts`) und danach an `addDart()` (`src/game.ts`).
