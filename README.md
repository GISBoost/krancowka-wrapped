# Krańcówka Wrapped 2026 · Łódź

Twój rok w komunikacji miejskiej: wybierz linię, przystanek i godzinę i zobacz w stories, jak jeździł Twój kurs. Dane z nagrań GTFS-RT ([easy-GTFS-RT](https://github.com/GISBoost/easy-GTFS-RT)), wszystko liczy przeglądarka, bez backendu.

Specyfikacja: `SPEC.md`. Raport danych: `docs/RAPORT_M0.md`. Postęp: `docs/PROGRESS.md`.

## Dane

```powershell
py -m venv .venv; .venv\Scripts\python -m pip install duckdb playwright
curl.exe -sSfo manifest.json https://gisboost.github.io/gtfs-dashboard/manifest.json
.venv\Scripts\python reference\build_data.py fetch --manifest manifest.json --tidy tidy --until 2026-12-15
.venv\Scripts\python reference\build_data.py build --manifest manifest.json --tidy tidy --out out --until 2026-12-15
```

Po buildzie: sprawdzenie slotów podejrzanych (`out/verified.json`, ok. 1,5 min) i indeks do wyboru kursu (tramwaj/autobus, przystanki w kolejności trasy, bez zjazdów do zajezdni):

```powershell
.venv\Scripts\python tools\investigate_suspect.py --tidy tidy --out out --db $env:TEMP\inv.duckdb --emit out\verified.json
.venv\Scripts\python tools\ui_index.py --manifest manifest.json --out out
```

Publikacja: workflow `build-and-deploy` (Actions → Run workflow, data końcowa `until`) buduje dane i wdraża `site/` na GitHub Pages.

`tidy/`, `out/` i `out.duckdb` nie trafiają do gita. Strona czyta dane z `site/data/` (lokalnie: `cmd /c mklink /J site\data out`).

## Podgląd i testy

```powershell
.venv\Scripts\python -m http.server 8000 -d site
node site/test_stats.mjs out --all
.venv\Scripts\python tools\shots.py
.venv\Scripts\python tools\interact.py
```

`shots.py` zapisuje zrzuty do `shots/` i generuje `site/og.png`.

## Atrybucja

Źródło danych: Urząd Miasta Łodzi, otwarte.miasto.lodz.pl. Przetworzone przez GISBoost. Projekt nieoficjalny, niezwiązany z MPK ani ZDiT. Krój Hanken Grotesk: SIL OFL 1.1 (`site/fonts/OFL.txt`).
