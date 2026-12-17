# Krańcówka Wrapped · Miasto (Łódź 2026): specyfikacja

Stan: 2026-12-17. Druga część obok apki pasażera (repo `GISBoost/krancowka-wrapped`).
Liczby z okna 14.07–15.12.2026. Miejsca **[DO DECYZJI]** mają domyślny wybór.

## 1. Co i po co

Stories o całej Łodzi, bez wybierania czegokolwiek: otwierasz i oglądasz. Potem pełne rankingi na osobnej stronie,
gdzie każdy znajdzie swoją linię. Na końcu przejście do apki pasażera („Sprawdź swój kurs”) i odwrotnie.

- Cel: materiał do udostępniania i ruch do apki pasażera.
- Poza zakresem v1: interaktywna mapa, inne miasta, wyjaśnianie przyczyn.
- Porażka, nawet gdy działa: ranking, w którym wygrywa błąd pomiaru.

Forma (wybrana): stories + strona rankingów, w tym samym repo. Odrzucone: interaktywna mapa (więcej pracy, słabsze
do udostępniania), same grafiki (nie ma gdzie odesłać ludzi).

Adresy: `site/miasto/index.html` (stories), `site/miasto/rankingi.html`.

## 2. Slajdy

| # | Slajd | Treść | Pole w `city_stories.json` |
|---|---|---|---|
| 1 | Okładka | „Łódź 2026”, zakres dat | `first`, `last` |
| 2 | Skala | 20 mln przyjazdów, 67% o czasie (wszystkie dni) | `total_all_days` |
| 3 | Zegar miasta | o 16 na czas 42%, o 21 79% (dni robocze) | `hours_workdays` |
| 4 | Tramwaj kontra autobus | o 15 oba 15,8 km/h; o 21 autobus 20,6, tramwaj 17,3 | `mode_speed` |
| 5 | Najszybsi | podium: tramwaje i autobusy | `rankings.fastest_*` |
| 6 | Najwolniejsi | podium j.w. | `rankings.slowest_*` |
| 7 | Najbardziej spóźnieni | 99, 73, 70 (mediana od 2,7 do 3,5 min) | `rankings.most_delayed` |
| 8 | Najbardziej pospieszni | 91B, 5, 58B: ok. 9% przyjazdów ponad minutę przed czasem | `rankings.most_early` |
| 9 | Szwajcarzy | 66 i Z3: 90% o czasie | `rankings.most_on_time` |
| 10 | Loteria | największy rozrzut między dobrym a złym dniem | `rankings.most_unpredictable` |
| 11 | Gdzie ginie popołudnie | 3 odcinki: wieczorem a 15–17 | `sections` |
| 12 | Najgorszy i najlepszy dzień | 30.10 (52%), 6.09 (82%) | `worst_day`, `best_day` |
| 13 | Finał | karta 1080×1920, „Udostępnij”, „Wszystkie rankingi”, „Sprawdź swój kurs” | |

Każdy slajd rankingowy: **3 miejsca**, numer linii w kolorze typu (tramwaj/autobus), jedna duża liczba przy pierwszym,
jedno zdanie definicji drobnym drukiem, liczba dni i zakres dat. Linie zastępcze (Z…) z dopiskiem „zastępcza”.
Jeśli 13 slajdów to za dużo na telefonie, wypadają 10 i 12 (zostają w rankingach) **[DO DECYZJI]**.

## 3. Strona rankingów

Wszystkie linie z `lines` w jednej liście, przełącznik metryki i filtr tramwaj/autobus, dotknięcie linii pokazuje
wszystkie jej wyniki. Plus trzy sekcje: przystanki (spóźnienia / przed czasem), odcinki, „jak to liczymy”.

Dodatkowe rankingi tylko tutaj: „Rozkład optymista”, „Gubią po drodze”, „Nadrabiają”, „Jak w zegarku” (najmniejszy rozrzut).

## 4. Definicje

Implementacja wzorcowa: `reference/build_city.py`. Te same reguły wierszy i dni co `build_data.py`.
Rankingi liczone są z **dni roboczych**. Pierwszy przystanek kursu pomijany.

| Ranking | Miara |
|---|---|
| najszybsze / najwolniejsze | suma metrów / suma sekund na odcinkach `seg_status = ok` (z postojami) |
| najbardziej spóźnione | mediana opóźnienia |
| najbardziej pospieszne | udział przyjazdów ponad 60 s przed czasem, **bez ostatniego przystanku kursu** |
| najpunktualniejsze / najmniej | udział w przedziale od −60 do +180 s |
| loteria / jak w zegarku | p90 − p10 opóźnienia |
| rozkład optymista | czas jazdy rzeczywisty / rozkładowy |
| gubią / nadrabiają | mediana po kursach: opóźnienie na ostatnim minus na pierwszym obserwowanym (min. 10 przystanków) |
| przystanki | udział ponad 5 min spóźnienia / ponad 1 min przed czasem, po nazwie przystanku |
| odcinki | mediana czasu przejazdu 15:00–16:59 minus 20:00–21:59 |

Progi: linia od 20 000 przyjazdów, obecna w co najmniej 60% dni roboczych i kursująca w ostatnich 10;
przystanek od 3000; odcinek od 500 w każdym z dwóch pasm. Rankingi obejmują 94 linie.
Kursy ukrywane w apce pasażera (p10 > 10 min i niezweryfikowane) są wyłączone z miar opóźnienia (153 sloty),
ale nie z prędkości ani odcinków.

## 5. Bramki jakości

1. **Skok na jednym słupku.** Przystanek, którego udział przewyższa obu sąsiadów na tych samych kursach o ponad
   10 pkt proc., wypada z rankingu i trafia do `stops_to_check`. Teraz: Rzgowska-Dąbrowskiego (33% przed czasem,
   przystanek dalej 3%), Okulickiego-Zgierska, Żwirki-Piotrkowska (spóźnienia).
2. **Piotrkowska Centrum → Piłsudskiego-Sienkiewicza:** rozkład daje 1 min, mediana 3 min o każdej porze.
   Możliwy błąd pomiaru. Nie pokazuj jako „korka”; sprawdź, bo dotyka też opóźnień w apce pasażera.
3. **Linie 43 i 99** wygrywają kilka kategorii. Przed publikacją porównaj po 10 kursów z surową tabelą.
4. Odcinki ze slajdu 11 obejrzyj na mapie. Przyczyny (remont, objazd) nie są w danych: nie zgaduj ich.
5. Przystanki na Legionów: ok. 70% ponad 5 min spóźnienia, ale to głównie wrzesień i październik
   (99% i 98%), w grudniu 28%. Pokaż miesiąc albo dopisek „głównie jesienią”.
6. Brak danych to nie odwołany kurs.

## 6. Stabilność (sprawdzone)

Policzone też tylko od 5.10 (nowa sieć), flagą `--since 2026-10-05`. Czołówki najszybszych, najwolniejszych,
najbardziej spóźnionych i najmniej punktualnych są takie same lub prawie takie same. Zmieniają się głównie
„pospieszne” i „gubią po drodze” (różnice między liniami są tam małe). Pokazujemy całe okno.

## 7. Technika

- `python reference/build_city.py --manifest manifest.json --tidy tidy --verified out/verified.json --out out/city_stories.json --until 2026-12-15`
- W `.github/workflows/deploy.yml`: ten krok po `investigate_suspect.py`, potem skopiować plik do `site/data/`.
  Typy linii biorą się z `tools/ui_index.py` (statyczny GTFS).
- Frontend: te same `style.css`, fonty, gesty i animacje co apka pasażera; wydziel wspólny odtwarzacz z `stories.js`
  zamiast kopiować. Karta przez `card.js`.
- Test: wynik skryptu równy `reference/golden_miasto.json`; zrzuty 360×640 i 390×844 każdego slajdu; zero błędów w konsoli.
- Start z `noindex`, jak apka pasażera.

## 8. Poprawka przy okazji (apka pasażera)

Slajd 2 porównuje kurs z linią z dni roboczych (`ontime_workdays`), a ranking linii na slajdzie 6 bierze wszystkie
dni (`ontime`). Ta sama linia ma więc dwa różne procenty (12: 70% i 72%). Ujednolicić na dni robocze.

## 9. Kamienie milowe

M0 skrypt i golden → M1 bramki 2–5 (**stop, decyzja Michała**) → M2 stories → M3 rankingi → M4 karta, linki
między częściami, workflow → M5 test na telefonie i publikacja po zgodzie.
