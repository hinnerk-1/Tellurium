# Gemini-Prompts für das Tellurium

Gewählt ist A. Die Prompts zu B bleiben nur zur Erinnerung stehen.

Stand 22.12.2026. Gehört zu den Entwürfen A und B in `ENTWUERFE.md`.

## Was Gemini liefert und was gerechnet wird

| Gemini | Anwendung (berechnet, darübergelegt) |
|---|---|
| A: Oberflächen (Messing, Emaille) · B: Landschaft und Himmel je Jahreszeit | das drehbare 3D-Modell mit Licht, Achse, Mond, Sonnenbahn, Schatten, Winkeln |
| keine Schrift, keine Zahlen, keine Pfeile | alle Beschriftungen, Monatsnamen, Werte |

Die Bilder zeigen deshalb **keine Sonnenbahn, keine Schatten mit Aussage und keine Schrift**. Was falsch sein könnte, kommt aus der Rechnung.

Eine drehbare Erde braucht eine echte Karte. Gemini erfindet Küstenlinien, sobald man genauer hinsieht. Dafür sind die freien 2K-Texturen vorgesehen, die schon in `assets/textures/README.md` stehen.

## Ablauf

1. Seitenverhältnis und höchste Auflösung in Gemini einstellen, dann den Prompt einfügen.
2. Bei Folgebildern (B2 bis B4) das erste gelungene Bild mit hochladen. Nur so bleibt die Kamera gleich.
3. Bild gegen die Prüfliste halten.
4. Original als `Gemini_Generated_Image_Tellurium_A1.jpeg` usw. in Downloads ablegen.

---

## Entwurf A: Das Messinginstrument

Das Instrument ist ein 3D-Modell (`probe/szene-a.js`). Gemini liefert dafür nur Oberflächen, keine Ansichten. Die früheren Prompts A1 bis A3 mit fertigen Bildern des Instruments sind hinfällig.

Für beide gilt: quadratisch (1:1), höchste Auflösung.

### A1 · Gebürstetes Messing (1:1)

> Nahtlos kachelbare Materialaufnahme von fein gebürstetem Messing, exakt senkrecht von oben fotografiert, füllt das ganze Bild. Feine, waagerechte Bürstspuren, sehr dezente Gebrauchsspuren, gleichmäßiger warmer Goldton in der Farbe #C9994A. Völlig gleichmäßige, diffuse Beleuchtung ohne Glanzlichter, ohne Verlauf, ohne Schatten, ohne Randabdunklung. Keine Gegenstände, keine Kanten, keine Schrift.

**Prüfen:** keine Glanzstellen (den Glanz rechnet das Modell) · vier Kacheln nebeneinander ohne sichtbare Naht.

### A2 · Helle Emaille für Tagesskala und Monatsfelder (1:1)

Die Farben der Monate legt die Anwendung darüber, damit sie genau zum Datum passen.

> Nahtlos kachelbare Materialaufnahme von cremeweißer Emaille eines alten Messinstruments, exakt senkrecht von oben, füllt das ganze Bild. Farbe #F4EFE1, kaum sichtbare feine Haarrisse, sehr dezente Alterung. Völlig gleichmäßige, diffuse Beleuchtung ohne Spiegelungen, ohne Verlauf. Keine Flecken, keine Linien, keine Schrift.

**Prüfen:** hell genug für dunkle Schrift · Haarrisse erst aus der Nähe sichtbar.

Für den Schulhof braucht es vorerst keine Bilder: Gips, Stein und Rasen entstehen aus den vorhandenen Texturen des Schulmodells.

---

## Entwurf B: Ein Baum, ein Jahr

Vier Bilder vom selben Standpunkt. Sie füllen die Schulhof-Ansicht und werden im Jahresstreifen ineinander überblendet.

### B1 · Juni (21:9)

> Stimmungsvolle, naturgetreue Landschaftsillustration mit feinem malerischem Strich, hochwertig wie in einem modernen Naturkundebuch. Blick von einem Schulhof in der flachen norddeutschen Landschaft genau nach Süden, Augenhöhe eines Menschen, weites Panorama. Der Horizont ist eine gerade, waagerechte Linie im unteren Drittel des Bildes. Links und rechts am Horizont stehen niedrige, zweigeschossige Schulgebäude mit rotem Klinker, Flachdach und langen Fensterbändern. Dazwischen freie Sicht. Über das ganze Bild verteilt stehen zehn bis zwölf einzelne Laubbäume mit Abstand zueinander, alle kleiner als die obere Bildhälfte. Im Vordergrund eine offene, ebene Rasenfläche ohne Gegenstände, die Mitte bleibt ganz frei. Der Himmel ist weit, klar und ruhig, nur zarte Schleierwolken. Hochsommer: volles, dunkelgrünes Laub, satter Rasen. Gleichmäßiges, weiches Tageslicht, die Sonne ist nicht im Bild, keine Lichtstrahlen, keine deutlichen Schlagschatten. Keine Menschen, keine Autos, keine Schrift, keine Schilder.

**Prüfen:** Horizont gerade und im unteren Drittel · Mitte des Rasens frei · keine Sonne, keine Schlagschatten.

### B2 bis B4 · Oktober, Dezember, April (21:9)

Jedes Mal **B1** mit hochladen, nicht das vorige Bild. Sonst wandern Bäume und Gebäude mit jedem Schritt.

> Verwende das beigefügte Bild als genaue Vorlage. Kamera, Bildausschnitt, Horizont, Gebäude, jeder einzelne Baum mit Stamm und Astform sowie der freie Vordergrund bleiben an derselben Stelle. Ändere nur die Jahreszeit: **[Text einsetzen]**. Die Sonne ist nicht im Bild, keine deutlichen Schlagschatten, keine Menschen, keine Schrift.

- **B2 Oktober:** goldgelbes bis rostrotes Laub, einzelne Blätter auf dem Rasen, milder Himmel mit warmem Dunst am Horizont
- **B3 Dezember:** kahle Bäume mit fein sichtbarem Astwerk, dünne Schneedecke auf Rasen und Flachdächern, blasser, kühler Himmel
- **B4 April:** hellgrünes, junges Laub, einige Bäume in zartrosa Blüte, frischer Rasen mit wenigen Gänseblümchen, klarer Himmel mit kleinen Wolken

**Prüfen:** Bilder übereinanderlegen. Horizont, Dächer und Stämme müssen sich decken.

### B5 · Weltraum (5:4)

Nur der Hintergrund. Die Erde setzt die Anwendung ein.

> Ruhiger, naturgetreuer Weltraumhintergrund für ein Lernmodell. Tiefes Nachtblau in der Farbe #0B1730. Vom linken Bildrand fällt warmes Sonnenlicht herein, die Sonne selbst liegt knapp außerhalb des Bildes. Der Lichtschein läuft weich aus und erreicht höchstens das erste Drittel der Breite. Rechts davon wenige, sehr feine, unregelmäßig verteilte Sterne unterschiedlicher Helligkeit. Die Mitte und die rechte Seite bleiben dunkel und leer. Keine Planeten, keine Erde, kein Mond, keine Nebel in bunten Farben, keine Linsenreflexe, keine Schrift.

**Prüfen:** Licht kommt von links · rechte zwei Drittel ruhig genug für die Erde.

---

## Andere Fächer

Derselbe Satzbau, nur das Material wechselt. Vorschlag für die Eröffnungssätze:

- **Biologie (besteht):** Prompt in `teilchenmodell-3d/docs/DESIGN.md`, warmes Elfenbeinpapier.
- **Physik:** folgt nach der Entscheidung zwischen A und B.
- **Chemie:** „Hochwertige naturwissenschaftliche Illustration von [Gegenstand] aus klarem, dünnwandigem Laborglas auf einem mattweißen Labortisch. Farbe tragen nur die Stoffe im Glas. Weiches Licht von links oben, feine Glanzkanten, heller Hintergrund #F3F8F7. Keine Schrift, keine Pfeile, keine Etiketten.“
- **Mathematik:** „Hochwertige Illustration von [Körper oder Fläche] aus fein gefrästem hellem Holz und gefaltetem Zeichenkarton, exakte Kanten, Blick schräg von oben, weiches Licht von links oben, Untergrund heller Zeichenkarton #F7F5F0. Keine Schrift, keine Zahlen, keine Hilfslinien.“
