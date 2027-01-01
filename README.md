# MB You – Deine Geschichte

**Bionik-Software · Michael Benter**

Android-App, die aus wenigen Angaben zu einer Person eine schöne, persönliche Geschichte erschafft – mit 19 Genres, 10 Erzählstilen, einstellbarer Länge, Fortsetzungen, prozeduralen Grafiken („Textures & Frames“), Cover, Rückseite, Inhaltsangabe, Autorenvita, Soundeffekten, sechs Begleitmusiken und Vorlesefunktion.

## APK bauen

### Variante A – automatisch über GitHub (ohne eigene Installation)
1. Neues GitHub-Repository anlegen und den Inhalt dieses Ordners hochladen (Push auf `main`).
2. Unter **Actions** startet der Workflow „APK bauen – MB You“ automatisch (oder manuell über *Run workflow*).
3. Nach ca. 5–8 Minuten unter dem Lauf das Artefakt **MB-You-Deine-Geschichte-APK** herunterladen → `MB-You-Deine-Geschichte-debug.apk` aufs Handy kopieren und installieren („Unbekannte Quellen“ erlauben).

Optional signierte Release-APK (für Play Store): Repository-Secrets `KEYSTORE_B64` (Keystore als Base64), `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` setzen.

### Variante B – lokal mit Android Studio
```bash
npm install
npx cap sync android
npx cap open android      # öffnet Android Studio → Build › Build APK(s)
```
oder im Terminal: `cd android && ./gradlew assembleDebug` → `android/app/build/outputs/apk/debug/app-debug.apk`
Voraussetzungen: Node 22+, JDK 21, Android SDK 36.

## Funktionen
| Bereich | Umsetzung |
|---|---|
| Splash | 4 s 3D-Animation (three.js): Ledereinband mit Goldprägung, rotierender Goldrahmen, Goldstaub, Lichtschweif · edler, tief-warmer Jingle (Flügel, Streicher, Glocke, Hall) |
| Theme | Business-Look Hell / Dunkel / System, Gold-Akzente |
| Geschichte | Eigene Handlungsidee + weitere Figuren, dazu Name, Geschlecht, Alter, Beruf, Ort, Eigenschaften, Leidenschaft, Traum, Begleiter, Stichworte |
| KI-Autor | plant zuerst Figuren und einen lückenlosen Kapitelplan, schreibt dann jedes Kapitel einzeln mit dem wörtlichen Ende des Vorkapitels → schlüssige Handlung. „Lang“ = 8 Kapitel à ca. 2.800 Wörter (~9 Buchseiten je Kapitel). Fortschrittsanzeige, Abbrechen, fehlende Kapitel nachschreiben |
| Lesen | Scroll-Ansicht oder Buch-Ansicht mit realistischem Umblättern (Page-Curl per Finger oder Antippen, Papiergeräusch); beim Vorlesen blättert das Buch automatisch um und markiert den Absatz |
| Export | PDF-Buch (A5), EPUB (E-Book-Reader), eigenes Format **.mbyou.html** (läuft in jedem Handy-Browser: Umblättern, Vorlesen, Musik) – in MB You wieder importierbar |
| Genres | Romantik, Erotik (18+, mit Altersabfrage), Horror, Comedy, Fantasy, Sci-Fi, Krimi, Thriller, Abenteuer, Drama, Märchen, Western, Mystery, Historisch, Dystopie, Kinder, Poetisch, Satire, Lebensgeschichte |
| Stile | Klassisch, Poetisch, Augenzwinkernd, Düster, Spannend, Märchenerzähler, Tagebuch, Noir, Episch, Briefroman |
| Weiterentwickeln | jederzeit neue Genres, Ereignisse, Figuren, Orte und Stil hinzufügen (1–3 Kapitel) |
| Länge | Kurz / Mittel / Lang – später im Leser änderbar |
| Grafiken | pro Passage: 19 Motiv-Welten, 12 Rahmen (Barock, Art déco, Viktorianisch, Gotisch, Keltisch, Neon …), Gold/Silber/Kupfer |
| Design | 37 Hintergrund-Texturen, 15 Text- + 15 Titelschriften, Text- und Akzentfarben (inkl. freier Farbwahl), Größe, Zeilenabstand, Initialen |
| Buch | Cover, Rückseite mit Klappentext, Inhaltsangabe, Autor mit Datum, Foto und Kurzvita, PDF-Buch (A5) und Bild-Export |
| Klang | 28 Soundeffekte auf beliebige Passagen (oder automatisch vorgeschlagen), 6 Begleitmusiken + eigene Musikdatei, getrennte Lautstärken, automatisches Absenken (Ducking) beim Vorlesen |
| Vorlesen | **Hörspiel mit eigenen Stimmen**: 10 fest eingebaute deutsche Sprecher (5 Frauen, 5 Männer, offline, 44,1 kHz), eigene Stimme je Figur, 14 Stimmungen, satzgenaues Umblättern; optional **Studio-Sprecher** (Gemini TTS); Handystimmen weiter wählbar |
| KI-Autor (optional) | **Google Gemini** (empfohlen), Anthropic Claude, OpenAI oder eigener Server – Anbieter und Modell per Auswahlliste, Modelle live vom Anbieter ladbar. Ohne KI arbeitet die App offline. |
| Speichern | Menü „Speichern & Import“ (Ordner-Symbol) und „Speichern“ im Leser: Dateiname frei wählbar, Android-Dialog „Speichern unter“ für den Speicherort; Bibliotheks-Sicherung und Import |

## Hinweise
- **MB Speaker**: Jede Android-TTS-Engine, die auf dem Gerät installiert ist, erscheint automatisch unter *Musik › Vorlesestimme › Sprach-Engine*.
- **Musik**: Die sechs Stücke werden live synthetisiert (Flügel-, Harfen-, Streicher-, Celesta-Modelle mit Hall) – keine Lizenzkosten. Eigene MP3s lassen sich jederzeit als Begleitmusik wählen.
- **Speicher**: Geschichten liegen lokal auf dem Gerät. Grafiken werden aus Parametern neu erzeugt und belegen daher kaum Platz.
- PDF-Exporte werden zusätzlich unter *Dokumente/MB You* abgelegt und über das Teilen-Menü angeboten.

## Projektstruktur
```
www/                 Web-App (läuft im Android-WebView)
  js/app.js          Oberfläche & Ablauf
  js/engine.js       Offline-Erzähler   js/genres.js  Genre-/Stilbibliothek
  js/ai.js           optionaler KI-Autor
  js/art.js          Texturen, Rahmen, Illustrationen, Cover
  js/splash.js       3D-Splash          js/audio.js   Jingle, Effekte, Musik
  js/tts.js          Vorlesen           js/book.js    Buchsatz & PDF
android/             natives Projekt (Capacitor 8)
  …/MBSpeechPlugin.java   TTS-Engine-Zugriff
tools/               Icon-/Splash-Generator
.github/workflows/   automatischer APK-Build
```

## Neu in 1.9
Speicherort für Hörbücher und Dateien in den Einstellungen wählbar. Aussprache: rund 3000 Wörter mit Spracherkennung geprüft, Lautschriften in `www/js/regie.js` (RESPELL), Prüfstand `tools/aussprache-*`.

## Neu in 1.8
Alle langen Aufgaben (Schreiben, Ändern, Regie, Hörbuch, Export) laufen im Hintergrund: kleine Anzeige in der App, Vordergrunddienst mit Fortschritt, Fertigmeldung, Speichern ohne Nachfrage unter Musik/Downloads › MB You (`www/js/aufgaben.js`, `www/js/uhr.js`, `ReadService.java`).

## Neu in 1.7
KI auf dem Handy: Gemma 4 E4B (Apache 2.0, 3,5 GB, einmaliger Download) über LiteRT-LM, kostenlos, ohne Schlüssel, offline (`MBLlmPlugin.java`, `www/js/ki.js`; Prüfstand: `tools/ki-*`, Workflow „KI auf dem Handy prüfen“). Google-Tagesgrenze wird sofort erkannt. Schreiben läuft bei ausgeschaltetem Bildschirm weiter.

## Neu in 1.6
Spracheingabe an allen Textfeldern (Spracherkennung des Handys, `www/js/diktat.js`, `MBSpeechPlugin.java`). „Geschichte ändern“: Ein Wunsch wird per KI auf alle Kapitel übertragen (Änderungsplan, Kapitel für Kapitel, Gegenlesen), mit Fortsetzen und Rückgängig.

## Neu in 1.5
Satzgenaues Weiterlesen, feste Besetzung je Buch, KI-Regie je Kapitel, Aussprache-Wörterbuch, Wort im ganzen Buch ersetzen, Hörbuch als .m4a, Wärmesteuerung, Lesen bei ausgeschaltetem Bildschirm.

## Sprecherstimmen
`tools/fetch-voice.sh` lädt vor dem Bau das Stimmmodell Supertonic 3 (Supertone Inc., Lizenz liegt bei) und sherpa-onnx (Apache 2.0) mit Prüfsummen. `regie.js` macht aus dem Text ein Drehbuch, `sprecher.js` spielt es, `MBVoicePlugin.java` ist die Verbindung zu Android.
