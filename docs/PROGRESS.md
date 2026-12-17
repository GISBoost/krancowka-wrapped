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

## W toku / następny krok
- Test na prawdziwym Androidzie i iPhonie (Michał), także w przeglądarkach FB, Instagram i TikTok; na iPhonie przytrzymanie, szybkie dotknięcia, udostępnianie.
- Decyzja Michała: B6 (kryterium najlepszego dnia) i wiarygodność linii 86.
- Ręczne porównanie 10 slotów z surową tabelą (SPEC 5.3), gdy będą niepuste surowe zrzuty z Łodzi.
- M6: zdjęcie `noindex`, wylistowanie, posty.

## Otwarte pytania
- Licencja feedu GTFS-RT: potwierdzić mailem z UMŁ (SPEC sekcja 9).
- Teksty typów pasażera (SPEC: do decyzji).
