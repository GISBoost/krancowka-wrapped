# Raport M0: dane, golden, sloty podejrzane, linia 86

Stan: 2026-12-17. Dane: manifest GTFS Dashboard, `--until 2026-12-15`, 124 dni (14.07–15.12.2026).

## 1. Golden

`reference/build_data.py build` odtwarza `reference/golden.json` co do wartości: miasto, przykład 12/1/744/07:55, liczniki, typy.
Jedyna różnica: `data_gz_mb` 54,3 zamiast 53,4 (inna wersja zlib, ta sama zawartość).

`site/stats.js` (przeglądarka) na `s/12/1_744.json.gz` 07:55 daje dokładnie `golden.example`.
Na wszystkich 14 247 plikach JS liczy 307 772 pokazanych i 1285 podejrzanych slotów, tak jak Python; żaden podejrzany nie trafia na listę godzin (`node site/test_stats.mjs out --all`).

Czas: pobranie 1 min 15 s (2,1 GB), build 3 min. `out/` 81 MB, w tym `index.json` 0,9 MB.

## 2. Sloty podejrzane (p10 > 600 s, dni robocze, n ≥ 20)

1285 slotów, pełna lista: `docs/suspect_slots.csv` (linia, kierunek, przystanek, godzina, n, mediana, p10, p90).

| godzina | sloty |
|---|---|
| 07–08 | 16 |
| 14 | 38 |
| 15 | 396 |
| 16 | 675 |
| 17 | 159 |
| 18 | 1 |

Linie: 99 (202), 96 (154), 75B (122), 86 (112), 75A (102), 55A (99), 87A (76), 87B (64), 70 (55), 80 (55), 59 (53), 73 (44), 65A (35), 54B (33), 57 (22), reszta < 20.
SPEC wymienia 99, 96, 55A, 75A, 75B, 87A, 87B; dochodzą **70, 80, 59, 73, 65A, 54B**.

95% slotów podejrzanych to szczyt popołudniowy 15–17, czyli godziny, w których całe miasto ma najmniej przyjazdów o czasie (16:00: 42%). To pasuje do realnych korków, ale nie wyklucza błędu dopasowania.

## 3. Linia 86 (kierunek 1, Retkinia Kusocińskiego)

### Co widać w tabelach tidy

**SPEC mówi „co drugi kurs narasta do 30–50 min”. Dane mówią coś innego.** To nie co drugi kurs, tylko co druga godzina na liście przystanku, i to z dwóch różnych rozkładów:

Kopernika–Łąkowa, dni robocze:

| godzina | dni | zakres | mediana | p10 |
|---|---|---|---|---|
| 15:33 | 41 | 05.10–15.12 | +20,1 min | +11,5 (podejrzany) |
| 15:41 | 38 | 14.07–30.09 | +4,7 min | +2,7 |
| 15:48 | 42 | 05.10–15.12 | +25,0 min | +14,8 (podejrzany) |
| 15:56 | 35 | 14.07–30.09 | +5,6 min | +0,6 |
| 16:03 | 42 | 05.10–15.12 | +25,9 min | +13,1 (podejrzany) |

- Stary rozkład (do 30.09): opóźnienia ok. 2–6 min.
- Nowy rozkład (od 5.10): kursy co 15 min, **wszystkie** popołudniowe spóźnione. Na ostatnich przystankach mediana 20–34 min.
- Opóźnienie rośnie płynnie wzdłuż trasy (np. kurs 15:17: +8,8 min na przystankach 2–6, +22,6 na 12–18, +31,3 od 25.). Bez skoków.
- Korelacja opóźnień kolejnych kursów tego samego dnia: **+0,75** (286 par, 15–17, X–XII). Naprzemienność dałaby wartość ujemną.
- Wzór utrzymuje się w październiku, listopadzie i grudniu (mediana na końcu trasy 20–34 min).
- Kierunek 0 (Pomorska) tego nie ma.
- Pary kursów zaobserwowanych na tym samym przystanku ≤ 60 s od siebie: kierunek 1: 370 z 28 038 (1,3%), kierunek 0: 31 z 28 549 (0,1%). Dwunastokrotnie więcej, ale to wciąż mały odsetek.
- Kurs startujący 16:57 (37 dni): +26 min już na początku, brak przystanków końcowych, pokrycie 0,83. Wygląda na kurs skrócony albo zjazd; do sprawdzenia osobno.
- Nowa trasa od 5.10 jest dłuższa (ma przystanki z `stop_sequence` ≥ 25, stara ich nie miała).

### Czego nie da się rozstrzygnąć z tych danych

1. **Czy autobus naprawdę jechał 25–30 min po rozkładzie, czy rozkład nowej trasy jest nierealny/źle dopasowany.** Płynny wzrost i dodatnia korelacja pasują do korka; tak samo pasowałby jednak rozkład z zaniżonymi czasami przejazdu na nowym odcinku albo przesunięcie pojazdów między kursami o stałą wartość.
2. **Czy pojazd był przypisany do właściwego kursu.** Tabele tidy nie mają numeru pojazdu. Potrzebne `raw-snapshots-*` (vehicle_id + trip_id + pozycja), albo obserwacja w terenie.
3. Te 1,3% par „dwa kursy w tej samej minucie” to może być bunching (realny), a może podwójne dopasowanie jednego pojazdu.

### Wpływ na aplikację (bez decyzji za Ciebie)

- Ukryte są tylko sloty z p10 > 10 min (reguła SPEC). Sloty 86 nowego rozkładu z p10 ≤ 10 min **są widoczne** i pokażą medianę ok. +20–25 min (np. 16:18, 16:33, 16:48 na Kopernika–Łąkowa).
- Godziny starego rozkładu są na liście w osobnej sekcji „Wcześniejsze godziny”, z własnym zakresem dat na każdym slajdzie.
- Decyzja M1 (ukryć całą linię, kierunek, okno 15–17, czy zostawić z adnotacją) należy do Ciebie.

## 4. Inne obserwacje

- Nagrania obejmują **06:00–22:00** (131 ze 135 dni „ok”). Kursów nocnych i przed 6:00 nie ma w danych; aplikacja ich nie pokazuje. Opisane w „Jak to liczymy”.
- Ranking linii (≥ 50 000 obserwacji): 87 linii, od 73 (48% o czasie) do 66 (91%).
- Punkt 3 z sekcji 5 SPEC (10 slotów ręcznie z surową tabelą) zostaje na M1: tu sprawdziłem tylko zgodność JS z Pythonem, nie zgodność danych z rzeczywistością.

## 5. Badanie slotów podejrzanych (2026-12-17)

Pytanie: czy te kursy naprawdę się spóźniają (korki, zbyt ciasny rozkład), czy pojazd przypisano do złego kursu?
Surowe zrzuty z numerem pojazdu nie pomogą: jedyny łódzki `positions-raw-lodz-2026-11-19` ma puste pliki (15 B).
Skrypt: `tools/investigate_suspect.py` (tabele tidy: `trip_id`, czasy odcinków rzeczywiste i z rozkładu). Dni robocze, kursy 14:30–18:00.

| | przejazdy | mediana opóźnienia | na starcie kursu | narasta po drodze | czas jazdy / rozkład | km/h jazda / rozkład |
|---|---|---|---|---|---|---|
| sloty podejrzane | 46 431 | +21,4 min | +1,7 min | +17,2 min | 1,38 | 12,4 / 17,0 |
| pozostałe | 3 604 838 | +2,6 min | +0,5 min | +1,4 min | 1,12 | 16,2 / 18,2 |

- **76% opóźnienia narasta w trakcie jazdy**, 24% to spóźniony start. Pojazdy fizycznie jadą wolniej, niż zakłada rozkład (czas jazdy liczony ze znaczników czasu przejazdu przez przystanki).
- Test złego przypisania: przy przesunięciu o jeden kurs opóźnienie skupiałoby się na wielokrotnościach taktu. Tak nie jest: 18,3% w pasie ±0,1 taktu, przy rozkładzie równomiernym 20% (pozostałe kursy z opóźnieniem > 10 min: 19,8%).
- Prawie wyłącznie wrzesień–grudzień (październik 17,5 tys., listopad 17,1 tys., lipiec–sierpień 65 przejazdów). Poza tramwajem 45 (3 poranne sloty, ukryte) to same autobusy.
- Tło miasta, 15:00–18:00: autobusy mediana +3,7 min i 23,5% przyjazdów > 10 min spóźnienia; tramwaje +1,9 min i 7,8%.
- Wyjątki ze spóźnionym startem (mediana > 10 min już na pierwszym obserwowanym przystanku): 118 slotów, głównie 99 kier. 0 (49), 73 kier. 0 (43, start +21 min), 86 kier. 1 (11).

**Wniosek:** sloty podejrzane to w większości prawdziwe, wolniejsze od rozkładu przejazdy autobusów w popołudniowym szczycie. Przyczyny (korki, remonty, nierealny rozkład nowej sieci) dane nie rozstrzygają.

**Reguła w aplikacji** (`out/verified.json`): slot podejrzany jest pokazywany, gdy mediana opóźnienia na starcie kursu ≤ 10 min i czas jazdy ≥ 1,15 × rozkład. Wynik: 1134 pokazane, 151 ukryte (118 ze spóźnionym startem, 33 poza oknem 14:30–18:00 albo niespełniające progu). Slajd 2 ma przy nich dopisek „w 9 na 10 dni ponad 10 min spóźnienia; opóźnienie narasta w trakcie jazdy”.
