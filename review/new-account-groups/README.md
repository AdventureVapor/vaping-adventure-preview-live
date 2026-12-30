# Neue Konten: atomare Einrichtung des Gruppenspeichers (Review)

Registrierung bleibt gesperrt. Keine Änderungen an der Live-Datenbank oder den bisherigen Konten durch diesen Branch. 

## Ablauf
- Anmeldung nach E-Mail-Bestätigung; falls bereits ein Cloud-Spielstand existiert, bleibt der vorhandene Ablauf erhalten.
- Leeres Cloud-Konto: explizite Bestätigung; lokale Daten bleiben lokal. Für eine spätere Übernahme den JSON-Export/-Import verwenden.
- Client erzeugt AES-GCM-Datenschlüssel, Passwort- und Wiederherstellungsschlüsselumschlag, verschlüsselten Ausgangsstand und sieben separat verschlüsselte Datengruppen.
- Die neue RPC legt Schlüsselumschlag/Ausgangsstand und Gruppen gemeinsam an, setzt die beiden Konto-Flags in derselben Transaktion. Der bisherige Speicher dient nur als schreibgeschützte Basis des aktuellen Runtimes, nicht als aktiver Spielstand.
- Client liest den Umschlag zurück, meldet sich erneut an und prüft beide Flags, liest und entschlüsselt alle sieben Gruppen. Erst dann zeigt er die erfolgreiche Einrichtung und den Wiederherstellungscode an.
- Fehler: kein Fallback auf den alten Speicher. Ist die RPC-Antwort verloren gegangen, wird nur gelesen. Bei Abbruch nach Commit erneute Anmeldung; ggf. neuen Wiederherstellungscode erstellen.

## Abnahme vor Rollout
1. SQL in isolierter Testdatenbank mit gleichen Tabellen, RLS, Triggern und bestehender Batch-RPC ausführen. Auth-Session eines bestätigten Testkontos verwenden.
2. Anonym, unbestätigt, fremde ID, abgelaufene Session, unvollständige Gruppe, ungültige Revision, bestehender Legacy-Spielstand, vorhandene Gruppen und konkurrierende Initialisierung müssen sicher scheitern; keine Teilzustände. Test mit Wiederholung und verlorener Antwort.
3. Neue Testregistrierung nur in freigegebener Testumgebung: einmal bestätigen, anmelden, Recovery-Code sichern. Alle sieben Gruppen Revision 1, beide Flags true; alte Daten unverändert. Eintrag/Foto speichern, neu anmelden und auf zweitem Browser prüfen. Altes Schreiben muss abgelehnt werden.
4. Existierende migrierte Konten erneut nur lesend anmelden. Alte unmigrierte Konten dürfen nicht still umgestellt werden.
5. Rollout erst nach Abnahme: SQL prüfen und gezielt aktivieren, kompatiblen Client bereitstellen und danach über Registrierung entscheiden. Produktionshost muss ausdrücklich unterstützt werden, nicht nur Preview-Live.

Lokaler Client-Test: `node review/new-account-groups/client.test.cjs` (Node mit globalem CryptoKey; getestet mit WebCrypto). Testet die Verschlüsselung und den RPC-Aufruf gegen einen Mock, nicht die DB.
