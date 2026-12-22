# Decyzje

## 2026-12-17: nazwa „Krańcówka Wrapped”
- Decyzja Michała. SPEC (sekcja 2) proponował „Pętla” i odradzał „Wrapped” (znak towarowy Spotify WRAPPED, USA nr 7763897) oraz „MPK” (nazwa przewoźnika).
- Alternatywy: „Krańcówka 2026”, „Pętla 2026”, „MPK Łódź Wrapped”.
- Ryzyko znaku towarowego przyjęte świadomie. Bez „MPK” w nazwie, bez logo MPK i wyglądu Spotify. Adres strony do ustalenia przy M5.

## 2026-12-17: zakres sesji M0–M4 lokalnie
- Bez commitów, bez publikacji. Sloty podejrzane ukryte regułą SPEC (p10 > 600 s). Linia 86 tylko opisana w `RAPORT_M0.md`; decyzja M1 należy do Michała.
- Środowisko: `.venv` w repo (duckdb, playwright), nic globalnie.

## 2026-12-17: drobne wybory implementacyjne (do zmiany jednym zdaniem)
- Nie łączę godzin różniących się o ≤ 2 min (SPEC sekcja 5, opcjonalne). Skrypt wzorcowy też tego nie robi.
- Lista godzin: „Aktualny rozkład” (≥ 4 obserwacje w ostatnich 7 dniach) i osobno „Rzadziej w ostatnich danych” (do 17.12 „Wcześniejsze godziny”, zmienione po audycie W5).
- Kalendarz i karta kończą się na ostatniej obserwacji slotu (godzina wycofana z rozkładu nie ma potem „braku danych”).
- Dzień roboczy odrzucony z całego okna (niepełne nagranie) pokazuję jako „brak danych”, nie ukrywam.
- Typ pojazdu (tramwaj/autobus) nie jest w danych, więc slajdy mówią „linia”, nie „tramwaj”.

## 2026-12-17: wybór kursu v2 (po uwagach Michała)
- Linie podzielone na tramwaje i autobusy (`route_type` ze statycznego GTFS: najnowszy + sprzed 5.10; 80A/80B bez typu → autobus).
- Przystanki łączone po nazwie (jedna pozycja zamiast kilku słupków); każda godzina z słupka z największą liczbą dni. Lista tylko z przystankami, które mają godziny do wyboru; kolejność z głównego wariantu trasy z ostatnich 14 dni; stare przystanki na końcu.
- Zjazdy do zajezdni (headsign „DO ZAJEZDNI”/„ZJAZD”) mają ten sam `direction_id` co trasa, ale jadą w drugą stronę: ich przystanki wypadają z listy (heurystyka po nazwie).
- „W obie strony”: dwa kursy liczone jako przejazdy (pula obserwacji z obu kursów; dzień z dwoma przejazdami waży podwójnie). Kalendarz: gorszy kurs dnia, po tapnięciu oba. Alternatywa odrzucona: dzień „o czasie” tylko gdy oba kursy o czasie (zaniża wynik i gubi dni z jednym pomiarem).

## 2026-12-17: sloty podejrzane pokazywane po sprawdzeniu (prośba Michała: „sprawdź, możliwe że dużo się spóźnia”)
- Pokazuję slot podejrzany (p10 > 10 min), gdy opóźnienie narasta po drodze: mediana na starcie ≤ 10 min i czas jazdy ≥ 1,15 × rozkład. Ukrywam 151 ze spóźnionym startem. Uzasadnienie i liczby: `RAPORT_M0.md` sekcja 5. Odchodzi od SPEC sekcja 5 („nie pokazuj”).
- Alternatywy: ukryć wszystkie (SPEC) albo pokazać wszystkie. Cofnięcie: usunąć `out/verified.json` i krok w workflow.

## 2026-12-17: publikacja testowa
- Osobne repo `GISBoost/krancowka-wrapped`, strona `gisboost.github.io/krancowka-wrapped/` (nowa ścieżka, nie rusza istniejących). Dane budowane w Actions, nie w gicie.
- (do 22.12.2026) Niewylistowana: brak linków z moich stron, `noindex` na obu stronach. Lokalnie zostają: `PROMPT.md`, `SOCIAL.md`, `design/`, `docs/suspect_slots.csv`.
- Alternatywy: wewnątrz `transit-index` (inny build, Astro) albo artefakt Claude (za mały limit na 80 MB danych).

## 2026-12-17: poprawki po audycie przed premierą (`AUDYT.md`)
- **B6, do potwierdzenia przez Michała:** najlepszy dzień tygodnia = mediana najbliżej 0 (|mediana|), najgorszy = najdalej, także przed czasem; różnica < 30 s → „Dni tygodnia są do siebie podobne”. SPEC (slajd 5: „mediana”) zostaje, zmienia się tylko kryterium. Alternatywa z audytu: najwyższy udział „o czasie” (wymagałby innych słupków).
- Kalendarz i karta: osobna klasa „przed czasem” (< −1 min, fiolet `#8A6BB8`); „≤1 min” zostaje „±1 min”. Święta w dni powszednie widoczne jako osobne pole.
- Tło slajdów `t-red` ciemniejsze (`#BA2F28` zamiast `#D2382F`) dla kontrastu: tekst 4,9:1, musztarda 3,1:1. Kolor marki w innych miejscach bez zmian.
- Ucięte w GTFS (40 znaków) nazwy przystanków uzupełniane w `ui_index.py`, tylko gdy uzupełnienie ostatniego słowa jest jednoznaczne.
- Historia przeglądarki: jeden wpis na krok wyboru i jeden na slajdy; ✕ wraca do wyboru godziny.

## 2026-12-21: uwagi Michała po audycie
- Wybór kursu i ekran startowy: zamiast koła i schodkowego wjazdu listy przejście w bok (nowy ekran odsłania się od prawej, przy cofaniu od lewej, jak cofanie w slajdach).
- Slajdy: treść na ok. 1/3 wysokości (wolne miejsce 1:2 nad i pod treścią; bez kalendarza i karty), większe nagłówki slajdów, pojazd na okładce rusza od razu, bez dopisku „pauza” w kalendarzu.
- Teksty: czekanie = „czekania ponad rozkład, zsumowane z N dni roboczych”; ranking linii opisany wprost (wszystkie kursy i przystanki, cały dzień); podpis 16:00/21:00 nad kafelkami; na starcie informacja, że nie zbieramy danych o użytkowniku.
- Analityka: wspólne konto GoatCounter GISBoost (`gisboostgithub`, jak reszta gisboost.github.io), wejścia na każdą stronę (od 2026-12-21, prośba Michała) i zdarzenie `krancowka-wrapped/linia-X` przy wyborze linii. `<link rel="canonical">` na każdej stronie, żeby ścieżka w GoatCounter nie zawierała kursu z linku (`?l=bez liczenia wejść (`no_onload`), tylko zdarzenie `krancowka-wrapped/linia-X` przy wyborze linii.s=bez liczenia wejść (`no_onload`), tylko zdarzenie `krancowka-wrapped/linia-X` przy wyborze linii.t=`). Teksty o prywatności na starcie i w metodyce to opisują.

## 2026-12-17: Miasto, przystanki Legionów wykluczone ręcznie
- Decyzja Michała. Legionów-Cmentarna, -Żeligowskiego, -Artyleryjska NŻ (65A/65B, wrzesień–październik) to artefakt objazdu (`RAPORT_MIASTO_M1.md`, bramka 5). Wypadają z rankingów przystanków i trafiają do `stops_to_check` (`MANUAL_EXCLUDE` w `reference/build_city.py`).
- Alternatywa odrzucona: filtr `seg_status = 'ok'` na odcinku dojazdowym (zmienia definicję dla wszystkich przystanków).

## 2026-12-17: Miasto, golden zaktualizowany
- Decyzja Michała. `reference/golden_miasto.json` = wynik `build_city.py` z obecnym `out/verified.json` (151 ukrytych slotów, jak apka pasażera) i `MANUAL_EXCLUDE`. Różnice względem golden z paczki: linia 99 (104 przyjazdy), `stops.latest`, `stops_to_check`.
- Alternatywa odrzucona: odtworzyć starą wersję `verified.json` (153).

## 2026-12-17: Miasto, decyzje po M1 (Michał)
- Piotrkowska Centrum → Piłsudskiego-Sienkiewicza (60 s w rozkładzie, 176 s mediana, płasko o każdej porze): bez zmian w danych, dopisek w `metodyka.html`.
- Linia 43 zostaje w „loterii” i „nadrabia”, z dopiskiem „od października, popołudnia”.
- Odcinek Obywatelska-Cieszkowskiego → Obywatelska-Jana Pawła II pominięty (`SECTION_EXCLUDE`). Na 5. miejsce wchodzi Radwańska-Wólczańska → Politechniki-Radwańska (55A/B/C, 77; szczyt 281 s we wrześniu, 373–432 s od października, wieczór 128–157 s). Golden zaktualizowany.
- Stories mają 13 slajdów (sekcja 2 SPEC_MIASTO).

## 2026-12-17: Miasto, frontend
- Wspólny odtwarzacz `site/player.js` (gesty, paski, animacje, formaty liczb); `stories.js` i `miasto/miasto.js` dają tylko slajdy. `shareCard(canvas, {name, text})` zamiast obiektu kursu.
- Stories miasta otwierają się od razu (bez ekranu startowego); ✕ prowadzi do rankingów.
- Dopiski do linii (43) są w `NOTES` w `site/miasto/miasto.js`, pokazywane przy „loterii” i „gubią/nadrabiają”.
- Style `.doc` przeniesione z `metodyka.html` do `style.css` (używa ich też strona rankingów).

## 2026-12-22: start z dwoma wejściami, jeden ranking linii, teksty przed premierą
- Ekran startowy: „Sprawdź swój kurs” i „Zobacz całą Łódź” (link do `miasto/`). Wcześniej miasto było dostępne tylko z ostatniego slajdu kursu. Krótsze teksty, żeby wszystko mieściło się od 320×568.
- Slajd „Twoja linia” bierze ranking z `city_stories.json` (94 linie, te same zasady co `miasto/rankingi.html`). Wcześniej osobny ranking 87 linii (≥ 50 000 pomiarów) dawał linii 12 inne miejsce (27.) niż strona rankingów (30.).
- Dzień tygodnia: dni porównywane tak, jak są pokazane (0,1 min); równe wartości to remis („we wtorki, w środy i w piątki”).
- Polska typografia w slajdach (`tie()` w `player.js`): jednoliterowe słowa i „na/do/od/po” przed liczbą nie zostają na końcu linii, liczba zostaje z jednostką.
- Teksty miasta: rodzaj zgodny z „linie” (Najszybsze, Najbardziej spóźnione…), nagłówki z numerem linii i typem pojazdu, odmiana „przyjazd/przyjazdy/przyjazdów”, „nawet N razy dłużej” liczone z danych zamiast „kilka razy”.

## 2026-12-22: grafika przy krawędzi, przejście do slajdów, kolory bez powtórzeń
- Pętla na starcie i na okładkach jest przypięta do lewej krawędzi (`preserveAspectRatio="xMinYMid meet"`). Wcześniej, gdy brakowało wysokości, rysunek centrował się i odsuwał od krawędzi.
- Po wyborze godziny slajdy wjeżdżają tym samym przejściem co kroki wyboru (`swap()` obejmuje `#stories`). Z linku slajdy pokazują się od razu.
- Sąsiednie slajdy nigdy nie mają tej samej rodziny kolorów (`t-night` i `t-ink` liczą się jako jeden ciemny). Miasto: czerwony, ciemny, papier, ciemny, papier, ciemny, musztarda, petrol, papier, ciemny, czerwony, papier, czerwony. Kurs: „Twoja Łódź” jest na papierze, jeśli przed nim stoi ciemny slajd.
- Wykres „Tramwaj kontra autobus”: subtelna oś km/h (linie co 2 km/h) i godziny co 3 h na osi poziomej.
- Podia w mieście czytają się jak `miasto/rankingi.html`: miejsce, numer linii, pojazd. Pod nagłówkiem „Tramwaje”/„Autobusy” pojazdu się nie powtarza; zostaje tylko „zastępcza”.
- Premiera 22.12.2026: wszystkie cztery strony indeksowalne. Tytuły z frazami, których ludzie szukają (punktualność, tramwaje i autobusy, Łódź, ranking linii), bez słowa „MPK”, żeby nie sugerować oficjalnego projektu. Strona miasta ma ukryty `h1` dla wyszukiwarek i czytników ekranu, bo cała treść rysuje się w JS. `index.html` ma dane strukturalne `WebApplication`. Mapa strony: `sitemap.xml`, zgłoszona w `robots.txt` gisboost.github.io.
