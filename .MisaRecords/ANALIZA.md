# Analiza balansu sesji (`.MisaRecords`)

Instrukcja i checklista do regularnego sprawdzania nagrań rozgrywki z profilera (`src/profiler/sessions/metrics.ts`).

## Jak uruchomić agregację

```powershell
# wszystkie sesje (tabela porównawcza + diffy balansu + szczegóły)
node scripts/analyzeRecords.mts

# szybki przegląd (sama tabela + diffy balansu)
node scripts/analyzeRecords.mts --summary

# porównanie ostatnich N sesji (np. przed i po zmianie balansu)
node scripts/analyzeRecords.mts --last 2

# wybrane pliki
node scripts/analyzeRecords.mts 2026-12-03_19-17-41.jsonl
```

Wskazówka: przed nagraniem wpisuj krótką notatkę w profilerze (np. `ironDrop 0.75, HQ2 7 bars`) — skrypt pokazuje ją przy nazwie sesji i automatycznie wypisuje diffy migawek `balance`.

---

## Co sprawdzamy i na jakie pytania odpowiadamy

Wzory w `scripts/analyzeRecords.mts` są zsynchronizowane z `src/profiler/sessions/metrics.ts` (wspólna miara = piwo: kamień po kursie wysyłki HQ, reszta po cenie sprzedaży z Targowiska z migawki nagłówka).

### 1. Czy kulki mają sens i się zwracają?
- **ROI kulki (`val / wage` oraz `val / (wage + hire)`):**
  - Czy kulka w średnim locie zarabia na swoją wypłatę (`ROI > 1.0x`)?
  - Jak wygląda **spadek wydajności Q1 → Q4** (`beer/s`, `blk/s`, `s/hit`, `s/touch`, `near`, `1stHit`, `gap`)?
  - Jeśli w Q3–Q4 ROI spada poniżej `1.0x`, a strefa jest wykopana dopiero w 30–40%, problemem jest pusta przestrzeń przy wyrzutniach / brak narzędzi na późniejszą część fazy.
- **Klasy krasnoludów (`Dwarf Classes ROI`):**
  - Czy gracz ma powód przesiadać się ze stażystów (`intern`) na `miner` / `pyro`?
  - Czy wyższe klasy bronią się ROI albo przynajmniej wyraźnie przyspieszają wydobycie kluczowych rud?
- **Palisady i bariery (`Bodies / Palisades`):**
  - Czy odbicia od palisad realnie zwracają koszt budowy?

### 2. Czy dość jest surowca i czy jest dobrze rozstawiony?
- **Wąskie gardła (`Bottlenecks`):**
  - Który surowiec blokuje dyrektywę fazy przez większość czasu? (Zdrowo: napięcie rozłożone, nie 100% na jednym surowcu.)
- **Rozstawienie i RNG między seedami:**
  - Porównuj między seedami: czas do `20 Fe` (AGH), `60 Fe` (HQ2), `24 Coal` (paliwo Huty) oraz **`0-Fe%`** (% kulek wracających bez żadnego żelaza).
  - Duży rozrzut między seedami (np. 20h vs 91h na węgiel) oznacza zbyt losowe rozstawienie żył względem szybu.
- **Zasoby i martwe zapasy (`Resources & Dead Stocks`, `Zone Depletion`):**
  - Które surowce tylko rosną bez wydatku (`[DEAD STOCK]`), a czego zostaje ogromna nadwyżka na koniec fazy?
  - Jeśli w folderze są raporty `balance-*.json`, skrypt sprawdza też werdykty `BLOCKED / ok / plenty / unneeded` na wielu seedach.

### 3. Czy da się być niezależnym po Fazie 1 (ekonomia piwa)?
- **Saldo bez dotacji (`Without subsidy` i tabela `Day 1..N`):**
  - Czy w późniejszych dniach Fazy 1 gracz wychodzi na zero / lekki plus **bez dotacji**?
  - Czy `stoneShipment` pokrywa `wages`?
  - Jak nisko spada zapas piwa (`min`) i czy stacje stoją w `idleNoBeer`?
  - `Days left w/o subsidy` — ile dni gracz przeżyłby po odcięciu dotacji w tempie z ostatniego dnia.

### 4. Tempo, progresja i wykorzystanie budynków
- **Długość Fazy 1:** cel z GDD to **~30 min realnego czasu gry gracza** (z normalnym korzystaniem z przyspieszenia `1×/2×/5×`, nie w czasie nominalnym `1×`). Czas nominalny traktuj jako pomocniczą miarę długości symulacji, a rozkład prędkości (`1x/2x/5x`) jako informację, kiedy gracz przyspiesza.
- **Kamienie milowe i 3 momenty celów (`Goals`):**
  - Czy AGH staje wystarczająco wcześnie (ok. połowy fazy lub wcześniej), żeby gracz faktycznie skorzystał z badań przed końcem Fazy 1?
  - Czy `waitRes` (czekanie na surowce) nie dominuje nad decyzjami, i czy badania AGH mają realny wpływ (`2h before -> 2h after`).
- **Huta i stacje (`Smelter`, `Stations`):**
  - Czy Huta stoi w `waitingFuel` / `waitingInput` czy prawie cały czas `idle`?
  - Ile czasu wyrzutnie i stacje są `flying` vs `idle` / `idleNoDwarf` / `idleNoBeer`.
- **Martwe okna (`Tempo`):** najdłuższe przerwy bez decyzji (`>= 1.5h` gry).

---

## Schemat porównania po zmianie balansu

1. Zagraj 2–3 sesje na różnych seedach z notatką opisującą zmianę.
2. Odpal `node scripts/analyzeRecords.mts --last 4` (np. 2 stare + 2 nowe).
3. Sprawdź kolejno:
   - **Balance diffs** — czy zmiana weszła dokładnie tak, jak miała.
   - **Tabela porównawcza** — czy czas realny mieści się w ~30 min (dla doświadczonego gracza może być szybciej, np. 20–25 min), czy poprawił się `ROI` i `Q1->Q4`, czy `NoSub` idzie w górę.
   - **Rozrzut seedów** (`Fe60h`, `24 Coal`, `0-Fe%`) — czy poprawa nie była przypadkiem szczęśliwego seeda.
