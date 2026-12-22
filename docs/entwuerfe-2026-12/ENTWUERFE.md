# Tellurium: zwei Entwürfe für die Oberfläche

Stand 22.12.2026. Entwurf. In beiden bisherigen Seiten kommt nur ein Hinweisknopf auf den Entwurf dazu.

## 3D-Proben der Weltraumansicht (aktueller Stand)

Die ersten Tafeln (https://claude.ai/artifact/HnLwMoeCkKQ2qxbnFoU3Es, privat) zeigten Standbilder und hatten zu wenig mit dem 3D-Modell zu tun. Seitdem gilt: Das vorhandene 3D-Modell bleibt der Mittelpunkt. Wo die Beschreibungen weiter unten davon abweichen, gelten die Proben.

- `probe/a-weltraum.html`: Sonne, Erde und Mond auf einem mechanischen Tellurium. **Gewählt am 22.12.2026**, ohne Zahnräder, mit schlichtem Arm. Die zwölf Monate laufen als farbige Felder bis zur Mitte (Winter blau, Frühling grün, Sommer gelb, Herbst rostrot), feine Messinglinien markieren den Beginn der Jahreszeiten. Das bisherige Modell bleibt daneben erhalten.
- `probe/b-weltraum.html`: dasselbe System im ruhigen Weltraum mit größerer Erde, darunter der Jahresstreifen als Datumsregler.
- `probe/a-schulhof.html`: das reale Schulgelände als helles Architekturmodell auf der Messingplatte unter einer Glaskuppel. Geometrie, Sonnenstand, Lichtbündel und Schattenstab kommen unverändert aus `js/`. Die Sonne lässt sich auf ihrem Bogen ziehen, das Laub der Bäume folgt dem Datum.
- Beide Weltraum-Proben nutzen `js/celestialBodies.js` unverändert. Kamera, Zeit und Bedienung liegen in `probe/kern.js`.
- Bedienung: Erde auf der Bahn ziehen ändert das Datum. In der Nahansicht dreht dasselbe Ziehen die Erde. Daneben ziehen dreht den Blick.
- Start: im Worktree `python3 -m http.server 8137 --bind 127.0.0.1`, dann `http://127.0.0.1:8137/probe/a-weltraum.html` bzw. `b-weltraum.html`.
- Ersatz: Erdkarte, Messing, Emaille und Bäume sind einfache gezeichnete Oberflächen.
- Offen: echte Erdtextur, Prüfung auf einem echten iPad.

Bildprompts: `GEMINI-PROMPTS.md`.

## Befund zum jetzigen Stand

- Beide Ansichten sind dunkle Technik-Oberflächen. Neben Knie, Lunge und Zelle wirken sie wie aus einer anderen Sammlung.
- Die Steuerleiste hat in beiden Ansichten fünf Abschnitte und muss auf dem iPad gescrollt werden.
- Schilder im 3D-Bild sind in der Übersicht zu klein zum Lesen.
- In der Weltraumansicht nehmen Diagramme und Leiste mehr Platz ein als das Modell.
- `assets/textures/` ist leer. Erde, Mond und Sonne laufen mit den gezeichneten Ersatztexturen.

## Übernommen aus den Bio-Modellen

Eine Leitfrage je Ansicht, Bild links groß, schmale Spalte rechts, Kopf mit Modellgrenzen und Lernweg, Raster 4 bis 48 px, Bedienelemente ab 44 px. Gemini liefert die Illustration, die Anwendung legt die berechnete Ebene darüber. Papier, Georgia und Petrol bleiben der Biologie vorbehalten.

## Entwurf A: Das Messinginstrument

- **Leitidee:** Das Tellurium ist wieder das, was sein Name sagt, ein feinmechanisches Gerät. Der Schulhof steht als Gipsmodell unter einer Glaskuppel auf derselben Platte.
- **Farben:** Stein `#E8EDF1`, Tinte `#14233B`, Emailleblau `#1B3A6B` für Bedienung, Messing `#A87B2F`, Sonnenocker `#D08A12`.
- **Schrift:** Jost für Titel und Zahlen, Source Sans 3 für Text.
- **Erkennungszeichen:** Messskala unter dem Titel, dort wo die Biologie den Petrolstrich hat.
- **Gemini-Bilder:** drei (A1 bis A3).

## Entwurf B: Ein Baum, ein Jahr

- **Leitidee:** Der Datumsregler ist ein Bild. Unter beiden Ansichten liegt dasselbe Jahrespanorama, und wer daran zieht, zieht durch die Jahreszeiten.
- **Farben:** Himmelsweiß `#F4F7FB`, Nachtblau `#10203A`. Die Akzentfarbe wandert mit der Jahreszeit: `#33752A`, `#9A5400`, `#9C3B2A`, `#2C64A8`.
- **Schrift:** Bricolage Grotesque für Aussagen und Zahlen, Figtree für Text.
- **Erkennungszeichen:** Die Überschrift ist ein Satz, der sich mit dem Datum ändert.
- **Gemini-Bilder:** fünf (B1 bis B5), davon vier vom selben Standpunkt.

## Vor dem Bau zu klären

- Entwurf B zeigt den Mond noch nicht. Er bräuchte dort eine eigene Station.
- Tempo, freies Drehen, Kameraansichten und die übrigen Hilfslinien fehlen auf den Tafeln. Vorschlag: in den Lernweg verteilen, statt alles gleichzeitig zu zeigen.
- Die Standortauswahl in Entwurf A ist nur angedeutet, die Tafel rechnet immer mit Delmenhorst.
- Schriften müssten wie bei den anderen Modellen lokal ausgeliefert werden.
