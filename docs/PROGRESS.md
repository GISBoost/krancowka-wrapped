# Postęp

Stan: 2026-12-17.

## Zrobione
- **M0**: dane do 15.12 pobrane i zbudowane (4 min), golden zgodny (poza rozmiarem 54,3 vs 53,4 MB). Raport: `docs/RAPORT_M0.md`, lista slotów podejrzanych: `docs/suspect_slots.csv`.
- **M2**: `site/stats.js` + `site/test_stats.mjs` (golden.example dokładnie; na wszystkich plikach shown/suspect = golden, zero podejrzanych na liście).
- **M3**: wybór linia → kierunek → przystanek → godzina, slajdy 1–9 (4, 5, 6 pomijane wg reguł SPEC).
- **M4**: karta 1080×1920 na canvas, `navigator.share` / pobranie / okienko „przytrzymaj” w przeglądarkach FB/IG/TikTok, deep link `?l=&d=&s=&t=`, ostatni wybór w `localStorage`, `metodyka.html`, `og.png` 1200×630.
- Weryfikacja: `tools/shots.py` (360×640, 390×844, desktop; 12, 86, 55A; zero błędów w konsoli), `tools/interact.py` (gesty, kalendarz, udostępnianie).

- **M1 (częściowo):** badanie slotów podejrzanych (`RAPORT_M0.md` sekcja 5): 1134 z 1285 pokazane (opóźnienie narasta po drodze), 151 ukryte.
- Animacje slajdów (wipe, słowa nagłówka, pętla z pojazdem, pop liczby, puls najgorszego dnia, ranking, stempel typu).
- **M5 (test):** repo `GISBoost/krancowka-wrapped`, workflow `.github/workflows/deploy.yml` (fetch → build → verified → ui_index → test → Pages). Strona niewylistowana, `noindex`.

- **Audyt przed premierą** (`AUDYT.md`, 2026-12-17): B1–B7, W1–W10, D1–D16 poprawione. Sprawdzone w mobilnym Chromium z dotykiem: `tools/interact.py` (dotyk przez CDP, cofanie, brak sieci, systemowe „Wstecz”/„Naprzód”, złe linki, szukanie bez polskich znaków), `tools/layout.py` (6 rozmiarów telefonu, poziomo, desktop), `tools/shots.py`, `test_stats.mjs --all`.

- **2026-12-22, test przed premierą:** przycisk „Zobacz całą Łódź” na starcie, ranking linii wspólny z miastem, poprawki polszczyzny. `interact.py`, `layout.py`, `test_stats.mjs --all` i układ 13 slajdów miasta na 5 rozmiarach telefonu bez błędów.

## W toku / następny krok
- Test na prawdziwym Androidzie i iPhonie (Michał), także w przeglądarkach FB, Instagram i TikTok; na iPhonie przytrzymanie, szybkie dotknięcia, udostępnianie.
- Decyzja Michała: B6 (kryterium najlepszego dnia) i wiarygodność linii 86.
- Ręczne porównanie 10 slotów z surową tabelą (SPEC 5.3), gdy będą niepuste surowe zrzuty z Łodzi.
- M6 (22.12.2026): `noindex` zdjęty, sitemap `site/sitemap.xml` w robots.txt gisboost.github.io, linki ze strony głównej GISBoost i mapy-analizy. Do zrobienia przez Michała: zgłoszenie sitemapy w Google Search Console, posty.

## Otwarte pytania
- Licencja feedu GTFS-RT: potwierdzić mailem z UMŁ (SPEC sekcja 9).
- Teksty typów pasażera (SPEC: do decyzji).

## Miasto (druga część, `SPEC_MIASTO.md`)
- **M0:** `reference/build_city.py` działa (2 min), wynik = golden poza 151/153 ukrytymi slotami (linia 99, inna wersja `verified.json`).
- **M1:** bramki 2–5 w `docs/RAPORT_MIASTO_M1.md`. Legionów (65A/B, wrzesień–październik) to artefakt objazdu, nie spóźnienie.
- **M2:** `site/miasto/index.html` + `miasto.js`, 13 slajdów z `city_stories.json`. Odtwarzacz wydzielony do `site/player.js` (wspólny z apką pasażera).
- **M3:** `site/miasto/rankingi.html` + `rankingi.js`: 94 linie, 8 rankingów, filtr tramwaj/autobus, wszystkie wyniki linii po dotknięciu, przystanki, odcinki, definicje.
- **M4:** karta miasta (`drawCityCard` w `card.js`), linki stories ↔ rankingi ↔ apka pasażera, sekcja `#miasto` w `metodyka.html`, krok `build_city.py` + test golden w workflow (niesprawdzony na GitHub).
- Poprawka sekcji 8: slajd 6 apki pasażera liczy ranking z dni roboczych (`ontime_workdays`).
- Następny krok (M5): test na telefonie, publikacja po zgodzie.
