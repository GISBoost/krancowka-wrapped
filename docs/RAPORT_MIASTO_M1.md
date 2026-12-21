# Raport Miasto M0–M1: skrypt, golden, bramki 2–5

Stan: 2026-12-17. Okno: 14.07–15.12.2026, 124 dni, w tym 88 roboczych (rankingi liczone z dni roboczych).
Skrypt: `reference/build_city.py` (bez zmian względem paczki), `--until 2026-12-15`, `--verified out/verified.json`. Pełny run: 2 min.

## M0. Golden

Wynik zgodny z `reference/golden_miasto.json` poza jedną przyczyną:

| pole | wynik | golden |
|---|---|---|
| `hidden_departures` | 151 | 153 |
| linia 99: `n` | 322 261 | 322 157 |
| linia 99: `ontime` / `late5` / `spread_s` | 0,4416 / 0,3821 / 890 | 0,4417 / 0,3819 / 889 |
| `total_workdays.n` | 15 556 558 | 15 556 454 |

- Przyczyna: obecny `out/verified.json` dopuszcza 2 sloty linii 99 więcej niż wersja, z której zrobiono golden (104 przyjazdy). 151 to ta sama liczba ukrytych slotów co w apce pasażera (`RAPORT_M0.md` sekcja 5), więc reguła „ta sama co w apce” jest spełniona.
- Kolejność w rankingach bez zmian. Wszystkie pozostałe pola, w tym liczby ze slajdów, są identyczne.
- **Do decyzji:** zaktualizować golden do wyniku z obecnym `verified.json` (proponuję) albo odtworzyć starą wersję `verified.json`.

## Bramka 2. Piotrkowska Centrum → Piłsudskiego-Sienkiewicza

449 m, rozkład 60 s. Mediana z dni roboczych (88 dni, 45 334 przejazdy `ok`) to 176 s.

- Profil godzinowy jest płaski: 170–178 s od 6 do 21. Miesiące: od 172 s (lipiec) do 178 s (grudzień). **To nie jest korek** i nie może trafić na slajd 11. Obecny skrypt i tak go tam nie wstawia, bo różnica szczyt–wieczór jest mała.
- Linie 8, 10A, 10B, 12, 13, 14, 18: 174–179 s. Linie 7 i 19: 117–130 s.
- Następny odcinek (→ Piłsudskiego-Kilińskiego) trwa 67 s przy rozkładzie 120 s, więc część czasu wraca. Suma median trzech odcinków (Mickiewicza-Żeromskiego → PC → P-S → P-K): ok. 410 s przy 360 s w rozkładzie.
- Wpływ na apkę pasażera: mediana opóźnienia rośnie o 116 s między PC a P-S, a w 80% przejazdów o ponad 60 s. Na Piłsudskiego-Sienkiewicza opóźnienia w apce są więc o ok. 1–2 min wyższe niż przystanek wcześniej i przystanek dalej.
- Na danych nie rozstrzygnę, czy to rozkład (60 s na 449 m przez duże skrzyżowanie), czy położenie punktu przystanku. Propozycja: bez zmian w apce, dopisek w `metodyka.html`. Decyzja Twoja.

## Bramka 3. Linie 43 i 99

Wygrywają: 99 w kategoriach „najmniej punktualna”, „najbardziej spóźniona”, „gubi po drodze” i 2. miejsce w „loterii” i „rozkład optymista”. 43 w kategoriach „loteria” (p90 − p10 = 1058 s) i „nadrabia” (−108 s).

**Surowa tabela:** 10 losowych kursów z każdej linii (seed 1) porównane wiersz po wierszu z plikami `tidy/lodz_tidy_*.csv.gz`: 20 z 20 zgodnych (`delay_s` po zaokrągleniu, liczba wierszy ta sama). Surowych zrzutów GTFS-RT nadal nie mam (jak w `PROGRESS.md`), więc to sprawdza ładowanie, nie sam pomiar.

**43 (tramwaj, 78 z 88 dni):**
- Od października rośnie p90: lipiec 241 s, wrzesień 527 s, październik–grudzień 1148–1304 s. Mediana z 35 s na 89–110 s.
- Od 5.10 w godzinach 15–18 od 47% do 80% kursów rusza ponad 10 min po czasie (przed 5.10 w całym dniu: 3–9% kursów, zależnie od wariantu). Najczęściej dotyczy to kursów do „Fala” (32% kursów).
- Opóźnienie w trakcie takiego kursu prawie się nie zmienia: mediana zmiany −15 s (928 kursów). Kursy mają 11–17 obserwowanych przystanków.
- Histogram opóźnień na starcie jest gładki od 5 do 29 min, bez skoków w wielokrotnościach taktu (20 min). Nie widać pomyłki w przypisaniu `trip_id`. Wygląda na opóźnienie przeniesione z poprzedniego kursu, ale przyczyny nie ma w danych.
- „Nadrabia” wynika z tego samego: kursy ruszają spóźnione i lekko nadrabiają. Wynik jest prawdziwy, ale to raczej popołudniowy efekt nowej sieci niż cecha linii.

**99 (autobus, 88 z 88 dni):** opóźnienie narasta po drodze (mediana +287 s na kurs), szczyt w październiku (mediana 354 s). Kursy z dużym opóźnieniem na starcie (> 10 min) są głównie w godzinach 15–17 (16–56%). Zgodne z `RAPORT_M0.md` sekcja 5. Nie widzę artefaktu.

## Bramka 4. Odcinki ze slajdu 11

Mapa: `docs/miasto_odcinki.geojson` (linia prosta między przystankami, współrzędne ze statycznego GTFS; przy kilku słupkach o tej samej nazwie brany jest pierwszy). Mediana czasu przejazdu 15–16 (szczyt) i 20–21 (wieczór), dni robocze, w sekundach:

| odcinek | m | lip | sie | wrz | paź | lis | gru | wieczór | linie |
|---|---|---|---|---|---|---|---|---|---|
| Kurczaki-Socjalna → Rzgowska-Kurczaki | 506 | 357 | 325 | 420 | 524 | 467 | 446 | 95–100 | 52, 75A, 75B, N3A |
| Czechosłowacka-Niciarniana → Niciarniana-Dw. Łódź Niciarniana | 442 | 146 | 177 | 379 | 453 | 428 | 446 | 68–69 | 54A, 54B, 64A, 64B |
| Jana Pawła II-Łaska → Włókniarzy-Mickiewicza | 882 | 428 | 290 | 369 | 464 | 520 | 533 | 187–194 | 52, 55A, 65A/B, 93, C8, N6, Z11 |
| Kopcińskiego-Tuwima → Piłsudskiego-Śmigłego-Rydza | 792 | 313 | 280 | 361 | 388 | 392 | 425 | 159–175 | 18 linii (tramwaje i autobusy) |
| Obywatelska-Cieszkowskiego → Obywatelska-Jana Pawła II | 406 | – | 212 | 264 | 404 | 230 | 232 | 104–112 | 25 linii |

- Niciarniana: skok od września (146–177 s → 379–453 s). Obywatelska: szczyt tylko w październiku. Pozostałe rosną od sierpnia.
- Przyczyn nie zgaduję. Na slajdzie proponuję tylko fakt: „po południu X min, wieczorem Y min”. Obywatelską lepiej pominąć albo dać dopisek „głównie październik”.
- Odcinki do obejrzenia przez Ciebie na mapie (OSM):
  [Kurczaki](https://www.openstreetmap.org/?mlat=51.71858&mlon=19.48776#map=17/51.71858/19.48776),
  [Niciarniana](https://www.openstreetmap.org/?mlat=51.77007&mlon=19.50633#map=17/51.77007/19.50633),
  [Kaliska](https://www.openstreetmap.org/?mlat=51.75308&mlon=19.43590#map=17/51.75308/19.43590),
  [Kopcińskiego](https://www.openstreetmap.org/?mlat=51.76449&mlon=19.48540#map=17/51.76449/19.48540),
  [Obywatelska](https://www.openstreetmap.org/?mlat=51.73632&mlon=19.44465#map=17/51.73632/19.44465).

## Bramka 5. Legionów: **artefakt objazdu, nie spóźnienie**

Udział przyjazdów ponad 5 min po czasie (dni robocze):

| przystanek | wrz | paź | lis | gru |
|---|---|---|---|---|
| Legionów-Żeligowskiego | 99% | 98% | 54% | 28% |
| Legionów-Artyleryjska NŻ | 100% | 98% | 51% | 25% |
| Legionów-Cmentarna | 99% | 98% | 50% | 28% |

- Obsługują je 65A i 65B, a dane zaczynają się 21.09 (wcześniej żadnej obserwacji).
- Na 1406 kursach 65A (wrzesień–październik) z obserwacją na Żeligowskiego mediana opóźnienia wynosi 28 s na Włókniarzy-Struga. Pięć kolejnych przystanków z rozkładu nie ma żadnej obserwacji. Na Legionów-Cmentarna jest już 1002 s, potem opóźnienie spada do 181 s na zajezdni Limanowskiego.
- Na odcinkach od Artyleryjskiej do Zachodniej-Lutomierskiej czas przejazdu ma medianę **0 s**, a status `ok` ma tam 0–2% przejazdów. Kilka przystanków jest „zaliczanych” w tej samej chwili. Spadek o ok. 13 min na 9 przystankach nie jest fizycznie możliwy.
- Wniosek: te opóźnienia to artefakt pomiaru (trasa niezgodna z rozkładem), nie realne spóźnienia. Dopisek „głównie jesienią” to za mało.
- Bramka „skok na jednym słupku” tego nie łapie, bo są to trzy sąsiednie przystanki naraz.
- Propozycja: przystanki rankingowe licz tylko z przyjazdów, w których dojazdowy odcinek ma `seg_status = 'ok'`, albo wyklucz te trzy przystanki ręcznie i dodaj do `stops_to_check`. Do sprawdzenia, czy problem dotyczy też innych przystanków (Kosynierów Gdyńskich-Trybunalska: 80% w październiku, Więckowskiego-Pogonowskiego: 67%).
- **Wpływ na apkę pasażera:** sloty 65A/65B na Legionów we wrześniu i październiku pokazują te same zawyżone opóźnienia. 65A jest na liście slotów podejrzanych (35 slotów, `RAPORT_M0.md`).

## Decyzje dla Michała przed M2

1. ~~Golden~~: **zdecydowane** – zaktualizowany do obecnego wyniku (151 slotów, Legionów wykluczone).
2. Piotrkowska Centrum → P-S: zostawić w apce i dać dopisek w metodyce?
3. 43 w „loterii” i „nadrabia”: pokazać (z dopiskiem „od października, popołudnia”) czy wyjąć z tych dwóch kategorii?
4. ~~Przystanki~~: **zdecydowane** – trzy przystanki Legionów wykluczone ręcznie (`MANUAL_EXCLUDE`). Nowe podium spóźnień: Kosynierów Gdyńskich-Trybunalska 60%, Więckowskiego-Pogonowskiego 49%, Żeromskiego-Mickiewicza NŻ 49% (dni robocze, 88 dni, 14.07–15.12). Sprawdzone tak samo jak Legionów: **to nie artefakt**.
   - Dane są od lipca w każdym miesiącu (Legionów: dopiero od 21.09). Udział rośnie stopniowo: Kosynierów (75A/75B) 29–36% w lipcu i sierpniu, 52–54% we wrześniu, 68–81% od października; Więckowskiego i Żeromskiego-Mickiewicza (72A/72B) 11–27% → 37–54% → 59–81%.
   - Profil kursów (październik, dni robocze; 478 kursów 75A, 798 kursów 72A) jest gładki. Odcinki mają status `ok` w 95–100% przejazdów, a czasy przejazdu mieszczą się w 47–155 s przy rozkładzie 60–180 s (zero zerowych czasów jak na Legionów).
   - 75A: opóźnienie powstaje przed przystankiem, na odcinku Kurczaki-cm. Kurczaki → Rzgowska-Kurczaki (488 s przy 300 s w rozkładzie, mediana z 501 na 722 s). To ten sam rejon co odcinek 1 ze slajdu 11. Na Kosynierów już tylko dojeżdża.
   - 72A: opóźnienie narasta stopniowo na Politechniki i Żeromskiego (mediana z 346 na 438 s).
   - Wniosek dla tekstu: „najbardziej spóźniony przystanek” to miejsce, gdzie autobusy przyjeżdżają spóźnione, a nie miejsce, gdzie spóźnienie powstaje. Proponuję tak podpisać ranking.
5. Obywatelska na slajdzie 11: pominąć czy dać dopisek o październiku?
6. 13 czy 11 slajdów (spec, sekcja 2).
