# Pętla 2026: specyfikacja

Stan: 2026-12-17. Autor pomysłu: Michał (GISBoost). Spec przygotowany dla Claude Code.
Miejsca oznaczone **[DO DECYZJI]** mają ustawiony domyślny wybór. Michał może go zmienić jednym zdaniem.

## 1. Co i po co

Strona na GISBoost w formacie pionowych „stories”, która pokazuje łodzianinowi rok **jego** kursu:
wybiera linię, przystanek i godzinę, dostaje kilka slajdów z prawdziwych nagrań GTFS-RT i obrazek do udostępnienia.
Zastępuje to kierunek „Transit Index” (ranking miast czytany raz) czymś, co ludzie pokazują innym.

- **Cel:** udostępnienia na FB, LinkedIn, Instagramie i TikToku oraz wejścia na GISBoost.
- **Sukces:** od otwarcia strony do własnego wyniku mniej niż 30 sekund na telefonie.
- **Poza zakresem v1:** konta, backend, śledzenie przejazdów użytkownika, inne miasta, ŁKA, dojazd z przesiadką.
- **Porażka, nawet gdy działa:** ktoś pokazuje palcem liczbę, która wynika z błędu danych.

## 2. Nazwa

**Pętla** (domyślnie) **[DO DECYZJI]**. Edycja: „Pętla 2026 · Łódź”. Podtytuł: „Twój rok w komunikacji miejskiej”.
Adres: `gisboost.github.io/petla/`.

Dlaczego: pętla to koniec linii, który każdy zna, i jednocześnie zamknięty rok. Jedno słowo, działa dla każdego miasta.

- Bez „Wrapped” w nazwie: Spotify ma zarejestrowany w USA znak towarowy WRAPPED (nr rej. 7763897).
- Bez „MPK” w nazwie: to nazwa przewoźnika, a strona nie jest jego produktem.
- Odrzucone: „Transport publiczny wrapped” (długie), „Kurs 2026” (kojarzy się ze szkoleniem), „Kasownik” (dobre, ale o biletach), „Rozjazd” (brzmi jak rozpad).
- Sprawdzone tylko szybkim wyszukiwaniem, bez baz znaków towarowych (UPRP, EUIPO).

## 3. Podejścia

| | Co | Zysk | Koszt |
|---|---|---|---|
| **A (wybrane)** | dane policzone z góry, małe pliki, wszystko liczy przeglądarka, GitHub Pages | zero serwera i kosztów, jak w `mapy-analizy` | dane odświeża się przebudową |
| B | backend z bazą (np. Supabase) | dowolne zapytania | koszt, utrzymanie, limity przy viralu |
| C | tylko slajdy o całym mieście | najszybsze | nie ma „mojego” wyniku, słaby powód do udostępnienia |

Punkty odniesienia:
- **MTA Rewind** (Nowy Jork, grudzień 2026): użytkownik podaje stację domową, docelową i porę dnia, bez konta. Ten sam mechanizm co tu.
- **tipsai/claude-wrapped-2026** (skill „Claude Wrapped”, licencja MIT): wzorzec ruchu i układu stories. Czytaj `references/quality.md` i `references/customize.md`. Nie kopiuj całej aplikacji: czyta dane o Claude i ma inny wygląd. Jeśli przenosisz kod, zachowaj notę MIT.

## 4. Przebieg i slajdy

Wejście: **linia → kierunek → przystanek → godzina rozkładowa** (tylko dni robocze w v1). Cztery ekrany wyboru, duże przyciski, ostatni wybór zapamiętany w `localStorage` (w try/catch). Link `?l=12&d=1&s=744&t=07:55` otwiera od razu stories.

| # | Slajd | Treść | Skąd | Pomijany, gdy |
|---|---|---|---|---|
| 1 | okładka | „Pętla 2026”, linia, przystanek, godzina | wybór | |
| 2 | o czasie | „Twój kurs był o czasie w X% dni” + wynik całej linii z tych samych (roboczych) dni: pole `ontime_workdays` | slot, `city.json` | |
| 3 | kalendarz | kwadrat na każdy dzień, najgorszy dzień z datą | slot | |
| 4 | czekanie | suma minut po rozkładzie, gdyby jechać nim codziennie | slot | suma < 10 min |
| 5 | dzień tygodnia | najlepszy i najgorszy (mediana) | slot | mniej niż 5 obserwacji na dzień |
| 6 | Twoja linia | miejsce w rankingu linii | `city.json` | linia bez rankingu (< 50 000 obserwacji) |
| 7 | Twoja Łódź | najgorszy i najlepszy dzień miasta; 16:00 kontra 21:00 | `city.json` | |
| 8 | typ pasażera | jedna z pięciu etykiet | slot | |
| 9 | podsumowanie | karta 1080×1920 + „Udostępnij” + „Sprawdź inny kurs” | wszystko | |

Typy (reguły sprawdzane po kolei, wynik zawsze ten sam dla tych samych danych):

| typ | warunek | zdanie |
|---|---|---|
| Sprinter | ≥ 15% dni przed czasem (więcej niż 1 min) | „Twój kurs nie czeka. Ty też nie możesz.” |
| Wybraniec | ≥ 85% o czasie | „Są tacy, którzy mają dobrze.” |
| Stoik | < 50% o czasie | „Czekasz. Nie narzekasz. No, prawie.” |
| Hazardzista | p90 − mediana ≥ 5 min | „Raz na styk, raz herbata na przystanku.” |
| Realista | reszta | „Parę minut w tę czy w tamtą.” |

Na slotach z dni roboczych rozkład wyszedł: Realista 34%, Stoik 25%, Wybraniec 24%, Sprinter 11%, Hazardzista 6%. Teksty są propozycją **[DO DECYZJI]**.

## 5. Definicje i bramki jakości

Obowiązują w potoku i w przeglądarce. Implementacja wzorcowa: `reference/build_data.py`.

- Opóźnienie: `delay_s` z tabel tidy, mediana na (linia, kierunek, przystanek, godzina, dzień).
- **O czasie: od −60 s do +180 s** włącznie.
- Mediana: średnia dwóch środkowych. p90 i p10: `v[floor(q*(n−1))]` z posortowanej listy.
- Odrzuć: pierwszy przystanek kursu, `|delay| ≥ 3600 s`, puste `delay_s`.
- Dzień: tylko `status == "ok"` w manifeście **i** co najmniej 100 000 wierszy (są daty z 9–20 tys. wierszy).
- Święta liczone jak niedziele (lista w skrypcie).
- Slot: pokazuj od 20 dni. Poniżej 20 można dołączyć godziny różniące się o ≤ 2 min, o ile same nie są w aktualnym rozkładzie (podnosi pokrycie z 89% do 94% aktualnych odjazdów). Skrypt wzorcowy tego jeszcze nie robi.
- „Aktualny rozkład” na liście godzin: slot z co najmniej 4 obserwacjami w ostatnich 7 dniach kalendarzowych okna.
- **Slot podejrzany:** p10 > 600 s (90% dni spóźniony ponad 10 min). Nie pokazuj, wpisz do raportu do ręcznego sprawdzenia. Takich slotów jest 1285 na ok. 309 tys.
- Brak danych to nie odwołany kurs. **Nigdzie nie pisz, że coś wypadło.**

### Znane problemy do sprawdzenia przed publikacją

1. **Linia 86, Retkinia, popołudnie:** co drugi kurs narasta do ok. 30–50 min opóźnienia, kursy pomiędzy nimi jadą prawie normalnie. Może to prawda, może błędne dopasowanie pojazdu do kursu. **Nie sprawdziłem na surowych pozycjach.** Sprawdź na `raw-snapshots-*` albo w terenie.
2. Podobne skupiska: linie 99, 96, 55A, 75A, 75B, 87A, 87B.
3. 10 losowych slotów porównaj ręcznie z surową tabelą, z czego 3 najgorsze w mieście.
4. Nowa sieć od 5.10.2026: wiele godzin istnieje dopiero od października (mediana 45 dni na aktualny odjazd). Każdy slajd pokazuje liczbę dni i zakres dat.
5. Październik wypadł najgorzej (mediana +117 s w dni robocze). Nie pisz, że to przez nową sieć: tego nie badano.

## 6. Dane i architektura

```
easy-GTFS-RT (release) ──► build_data.py ──► out/ ──► GitHub Pages ──► przeglądarka
     tidy csv.gz             DuckDB          index.json, city.json, meta.json,
                                             s/<linia>/<kier>_<przystanek>.json.gz
```

- Jeden plik na (linia, kierunek, przystanek): JSON `{ "07:55": base64(Int16 LE) }`, jedna liczba na dzień z `meta.days`, brak = −32768. Spakowany gzip, rozpakowanie w przeglądarce przez `DecompressionStream`.
- Zmierzone dla Łodzi (do 15.12): 14 247 plików, **53 MB** łącznie. Użytkownik pobiera kilka małych plików.
- **Danych nie commituj.** Workflow w Actions: `fetch` → `build` → `actions/deploy-pages`. Przy takim wdrożeniu najlepiej osobne repo `GISBoost/petla` (strona pod `gisboost.github.io/petla/`) **[DO DECYZJI: nowe repo czy wewnątrz transit-index]**.
- Pobieranie: ok. 2,7 GB tabel tidy dla Łodzi; cache w Actions. Adresy bierz z `manifest.json` GTFS Dashboard, nie z API GitHuba.
- Plik `.duckdb` (ok. 700 MB) powstaje obok `out/`, nie w środku.
- Frontend: vanilla JS, bez frameworka i builda (wzorzec `mapy-analizy`). Osobno: `stats.js` (czyste funkcje, testowane), `stories.js`, `card.js` (canvas).
- Z `transit-index` weź design (tokeny) i doświadczenie z danymi; nie przenoś filtra obszaru ani progów rankingu miast, tu nie są potrzebne. Nie importuj kodu `easy-OTP` (GPL).
- `transit-index` zostaje bez zmian. Jego liczby punktualności dotyczą tylko rzadkich linii, więc będą inne niż w Pętli.

## 7. Wygląd

- Wzór: `design/petla_makieta.png` (makieta, nie finalny projekt).
- Kolory i fonty z design systemu transit-index: papier `#EFE8D8`, atrament `#1E1D26`, czerwień `#D2382F`, petrol `#2E5E6F`, musztarda `#EAB141`, noc `#121827`; Hanken Grotesk, self-hosted (`latin` + `latin-ext`).
- Kadr 9:16, działa od 360×640; na desktopie ramka telefonu. Tekst min. 14 px.
- Gesty: tap w prawo/lewo, swipe, strzałki; pasek postępu; przytrzymanie pauzuje.
- Liczby nabijają się od zera, kalendarz wypełnia się po kwadracie. `prefers-reduced-motion` wyłącza.
- Kalendarz: pięć klas (≤1, 1–3, 3–6, 6–10, >10 min), brak danych wyraźnie inny, legenda i wartość po tapnięciu (nie sam kolor).
- Dźwięk: nie w v1.

## 8. Udostępnianie

- Karta 1080×1920 rysowana na `<canvas>` (nie zrzut DOM). Ważne treści z dala od górnych i dolnych ok. 250 px, bo zasłania je interfejs stories.
- `navigator.share({files:[png]})`, a gdy niedostępne: pobranie pliku.
- **Przeglądarki wbudowane w FB, Instagram i TikTok** często blokują pobieranie. Pokaż wtedy obrazek jako `<img>` z napisem „przytrzymaj, żeby zapisać” i „otwórz w przeglądarce”. Przetestuj na prawdziwym telefonie we wszystkich trzech.
- Na karcie: adres strony, źródło danych, zakres dat.
- Statyczny obraz Open Graph 1200×630 dla linków.

## 9. Prywatność i atrybucja

- Nic o użytkowniku nie wychodzi z przeglądarki. Bez analityki w v1.
- Stopka: „Źródło danych: Urząd Miasta Łodzi, otwarte.miasto.lodz.pl. Przetworzone przez GISBoost. Projekt nieoficjalny, niezwiązany z MPK ani ZDiT.”
- Portal miasta pozwala na wykorzystanie z podaniem źródła; dla samego feedu GTFS-RT strona zbioru nie podaje nazwy licencji (wg `transit-index/docs/licenses.md`). Warto to potwierdzić mailem.
- Bez logo MPK i bez wyglądu Spotify.
- Strona „Jak to liczymy”: definicje z sekcji 5, ograniczenia, link do easy-GTFS-RT.

## 10. Testy (bramka publikacji)

1. `build_data.py build ... --until 2026-12-15` odtwarza `reference/golden.json` (drobne różnice tylko, gdy release'y zostały przebudowane).
2. `stats.js` na pliku `s/12/1_744.json.gz`, slot 07:55, daje dokładnie `golden.example`.
3. Żaden slot z `suspect` nie pojawia się na liście.
4. Playwright: pełne przejście na 360×640 i 390×844, zrzut każdego slajdu, zero błędów w konsoli, obejrzane oczami.
5. Długie nazwy przystanków i linie z literami (55A, Z13) nie rozwalają układu.

## 11. Kamienie milowe

Termin **[DO DECYZJI]**: zamrożenie danych **22.12** (przed świąteczną przerwą), publikacja **28.12**.
Nagrywanie działa dalej, więc pełniejszą edycję można przebudować w styczniu.

- **M0** Repo, `build_data.py`, golden się zgadza, raport slotów podejrzanych.
- **M1** Ręczne sprawdzenie linii 86 i 10 slotów. Decyzja: co ukrywamy. **Stop, czekaj na Michała.**
- **M2** `stats.js` z testami, wybór kursu.
- **M3** Slajdy 1–9.
- **M4** Karta, udostępnianie, deep linki, „Jak to liczymy”.
- **M5** Workflow budujący i wdrażający, testy na telefonie.
- **M6** Publikacja po zgodzie Michała.

Jeśli czasu brakuje, z v1 wypadają slajdy 5 i 6.

## 12. Później

- Przystanek docelowy: kilometry i godziny w pojeździe.
- Kolejne miasta (nagrywanych jest ok. 30). Każde wymaga kalibracji progu dnia i sprawdzenia danych.
- Konkretne pojazdy („ile razy wiozła Cię ta sama Pesa”): tabele tidy nie mają numeru pojazdu; czy mają go surowe zrzuty, trzeba sprawdzić.
- Eksport wideo dla TikToka.
