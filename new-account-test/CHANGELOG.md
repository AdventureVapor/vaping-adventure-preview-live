# Cloud-Einwilligungstest – Testhistorie

## 02.01.2027
- Neue Schaltfläche „Cloud-Zugriff erneut prüfen“: prüft mit derselben laufenden Sitzung den Einwilligungsstatus vor und nach lesenden Metadatenabfragen an beide Cloud-Tabellen. Keine gespeicherten Testdaten ändern oder löschen.
- Nach einem bestätigten Zugriffsstopp: 0 zugängliche Spielstände und 0 Datengruppen erforderlich, dann Test-Sitzung abmelden und lokale Schlüssel aus dem Speicher entfernen. Unklare Antworten führen zum Sicherheitsstopp.
- Fünf isolierte Mock-Tests bestanden (erlaubt, widerrufen, alte Sitzung, unerwartete Sichtbarkeit, fehlende Gruppe). Gehosteter PC/iPhone-Paralleltest ausstehend; Neuladen beendet die lokale Sitzung und ist deshalb nicht als Nachweis geeignet.

- Live-Abnahme: PC-Leseprobe 7/7, danach PC-Widerruf; iPhone bestätigt in bereits geöffneter Sitzung 0 Spielstände / 0 Gruppen lesbar, ohne Neuladen. Datenbank bestätigt sieben unveränderte verschlüsselte Gruppen und protokollierten Widerruf (Epoche 8); erneute Einwilligung (Epoche 9) protokolliert. Keine Änderung an Produktionsdaten.

- Wiederherstellung nach erneuter Einwilligung durch Betreiber bestätigt: 7/7 Gruppen entschlüsselt, 1 Testeintrag, 1 Testfoto. Revisionsabgleich Epoche 9 unverändert. Paralleltest und Wiederherstellung abgenommen.

- Legacy-Konten: separate Read-only-Vorprüfung hinzugefügt (fest an MVA Migration Test gebunden). 6/6 isolierte Node-Mockfälle bestanden (v1/v2, unzulässiges Konto, vorhandene Gruppen, geänderter Legacy-Stand, fehlerhafte Entschlüsselung). Authentifizierte Live-Prüfung ausstehend; keine Migration, keine App-Daten geschrieben.

- Bestandskonten: 6/6 Offline-Vertragstests mit künstlichen, bereits vorhandenen A256GCM-Gruppen und realer WebCrypto bestanden. Auth/RLS/DOM simuliert; gehostete Erst-Einwilligung mit separatem Bestandskonto weiterhin offen. Test-Guard nur Singleton-Neukonto; keine DB-Änderung. Abnahmeplan in `existing-consent-plan.md`.
