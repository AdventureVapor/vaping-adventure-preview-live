# Bestandskonten – Einwilligungs-Abnahme

Stand 02.01.2027, ausschließlich Testumgebung.

## Ausgangslage
Die Produktionskonten besitzen bereits sieben verschlüsselte Gruppen, Legacy-v2-Schlüsselhülle und aktivierte getrennte Cloud-Laufzeit; Legacy-Schreiben sind blockiert. Keine Wiederinitialisierung und keine Rekonstruktion aus einem möglicherweise veralteten Legacy-Spielstand. Die vorhandenen Datengruppen sind maßgeblich; die Legacy-Hülle dient der Schlüsselerstellung/-entschlüsselung.

## Offline-Abnahme
`node new-account-test/existing-consent-contract-test.cjs` (Node 22+). Verwendet die echten Client- und AES-GCM-Module, simuliert DOM, Auth und RLS. Der künstliche Gruppenbestand unterscheidet sich absichtlich vom älteren Gesamtbestand. Alle sechs Tests bestanden: keine Datenlesung vor Einwilligung, Entschlüsselung der maßgeblichen Gruppen mitsamt unveränderten Revisionen, Widerruf ohne Datenänderung, Ablehnung ohne Zugriff, Sicherheitsstopp bei unvollständigen Gruppen, Ablehnung unzulässiger Konten. Kein echter Backend- oder Browser-Test.

## Gehostete Abnahme – noch ausstehend
Der Test-Guard erlaubt derzeit ausschließlich das eine explizit hinterlegte, als neues Konto markierte Testziel (Singleton). Kein vorhandenes Konto umwidmen. Dediziertes synthetisches Tagebuchkonto mit sieben bereits befüllten Gruppen und ohne Einwilligungszustand vorbereiten; entweder separat isolierte Testinstanz oder gezielt erweiterte Testziel-Allowlist mit explizitem Bestandskonto-Marker und weiterhin strikter serverseitiger Kontoprüfung. Keine Öffnung für beliebige Nutzer. Keine Produktionskonfiguration ändern.

1. Künstlichen Bestand und verschlüsselte Medien **vor** Aktivierung des Scopes erfassen (Revisionen, Hashes, Anzahl, Schlüsselhülle); kein echter Tagebuchbestand kopieren.
2. Mit PC und iPhone anmelden: vor Einwilligung kein Zugriff auf Legacy, Gruppen oder private Medien, keine Initialisierung; Ablehnen führt zur Abmeldung.
3. Einwilligung erteilen, sieben Gruppen aus dem maßgeblichen Bestand entschlüsseln, Medien bytegenau prüfen; ursprüngliche Revisionen und Hashes unverändert.
4. Parallele Sitzung prüfen; auf PC widerrufen, auf iPhone ohne Reload alten Zugriff und Schreibversuche blockiert bestätigen, keine Daten löschen.
5. Neu anmelden und erneut einwilligen; 7/7 sowie Medien und Hashes unverändert. Alte Sitzungen nicht automatisch reaktivieren. Unvollständige oder manipulierte Gruppen führen zum Stopp ohne Reparatur/Initialisierung.
6. Berechtigungen von nicht zum Test gehörenden Konten und bestehendem Testziel unverändert prüfen. Erst danach Produktions-App-Integration separat vorbereiten und freigeben lassen.
