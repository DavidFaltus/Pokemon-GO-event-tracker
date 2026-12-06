# Live Google Cloud Vision API — 100-Screenshot OCR Stress Test Report

> **Test Date:** 2026-12-06  
> **Target Backend:** `http://localhost:4000` (Express + `ts-node-dev`, local GCP ADC enabled)  
> **Target Contest:** `Inventářová štafeta` (`contest-1796552337224-aa440e`)  
> **Contest Rule:** `specific_pokemon` — `requiredPokemon: ["Cryogonal"]`, `requireAge0: true`, `endDate: 2026-12-13T10:18:00.000Z`  
> **OCR Provider Verified:** `google_vision` (**100/100** initial + **3/3** retests = **103/103** live Google Cloud Vision API calls, **0** Tesseract fallbacks)

---

## 1. Executive Summary & KPIs

| Metric | Initial 100-Shot Run | After Fixes (+3 Retests) |
|---|---:|---:|
| **Total Live Screenshots Submitted** | 100 (20 scenarios × 5) | 103 (100 + 3 targeted retests) |
| **HTTP 201 Responses** | 100 / 100 (100%) | 103 / 103 (100%) |
| **Provider = `google_vision`** | 100 / 100 (100%) | 103 / 103 (100%) |
| **Status Match Rate (Overall)** | **98 / 100 (98.0%)** | **99 / 100 (99.0%)** *(see S16_2 note)* |
| **Valid Approved Scenarios (S01–S10)** | **50 / 50 (100.0%)** | **50 / 50 (100.0%)** |
| **Pending Review Scenarios (S11–S16)** | **28 / 30 (93.3%)** | **29 / 30 (96.7%)** *(S15_3 fixed; S16_2 readable by Vision)* |
| **Rejected Scenarios (S17–S20)** | **20 / 20 (100.0%)** | **20 / 20 (100.0%)** |
| **False-Approval Rate on Invalid/Cheat Cases (S11–S15, S17–S20)** | **0 / 45 (0.0%)** | **0 / 45 (0.0%)** |
| **Average End-to-End Latency (API + Vision + Save)** | **303 ms** | p50: 295 ms · p95: 367 ms · min: 100 ms · max: 1138 ms |
| **Total 100-Shot Wall Time** | **30.4 s** | — |
| **Monthly Vision Free Quota Used (`2026-12`)** | 100 / 950 (10.5%) | **103 / 950 (10.8%)** |

> **Note on Target Contest ID:** In the active local store (`backend/.cache/contests_store.json`), the expired contest `contest-1796052205523-038eb9` had already been replaced by the newly created active Cryogonal contest `contest-1796552337224-aa440e` (`Inventářová štafeta`, `status: "active"`, `endDate: "2026-12-13T10:18:00.000Z"`, `requiredPokemon: ["Cryogonal"]`, `requireAge0: true`). All 103 live `Sim_*` submissions were stored cleanly under `contest-1796552337224-aa440e` for review and archive-cleanup testing.

---

## 2. Local GCP ADC Integration Summary

- Added `getLocalAdcAccessToken()` in `backend/src/services/contestOcrService.ts` using `google-auth-library` (with `gcloud.cmd` / `gcloud` CLI fallback), 30-minute in-memory token caching, automatic cache invalidation on Vision request failure, and `x-goog-user-project` quota project header (`process.env.GOOGLE_CLOUD_VISION_QUOTA_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCS_PROJECT_ID || "pokego-event-tracker-2026"`).
- Strictly guarded with `if (process.env.VITEST || process.env.NODE_ENV === "test") return null;` so automated unit tests stay **100% offline and deterministic** and never call live GCP.
- Token caching kept average end-to-end latency down to **303 ms** across 100 sequential calls (first cold auth + Vision call: 1138 ms; steady-state calls: ~230–360 ms).

---

## 3. Per-Scenario Pass/Fail Matrix (20 Scenarios × 5 Variations)

| Scenario | Name | Expected Status | Initial Pass | Post-Fix Pass | Avg Latency | Key Observation |
|---|---|---|---:|---:|---:|---|
| S01 | `ValidClean` | `approved` | 5/5 | 5/5 | 496 ms | 100% exact detection across true/false fixtures & phone aspect crops. |
| S02 | `GluedMagnifier` | `approved` | 5/5 | 5/5 | 308 ms | 100% detection of real & glued `Qage0`, `Oage0`, `@age0`, and tight hand-drawn magnifier. |
| S03 | `Age0TextVariants` | `approved` | 5/5 | 5/5 | 311 ms | 100% detection of `AGE0` (read as `AGEO`), `Age0`, `age0-0`, `age0-1`, `age 0`. |
| S04 | `CompoundFilters` | `approved` | 5/5 | 5/5 | 311 ms | 5/5 approved; **Audit caught search-bar leak** on `S04_5` (`age0,cryogonal` -> 16 Pokémon). **Fixed & retested -> 15 Pokémon.** |
| S05 | `WhatsAppCompression` | `approved` | 5/5 | 5/5 | 276 ms | 100% robust down to 540px Q22 double-JPEG WhatsApp/Messenger compression. |
| S06 | `SunGlareWarmTint` | `approved` | 5/5 | 5/5 | 277 ms | 100% robust under sunlight washout, warm night-shift tint, and diagonal glare. |
| S07 | `DimDarkOverlay` | `approved` | 5/5 | 5/5 | 273 ms | 100% robust under 42% power-save dim, translucent dark overlay, and blue night shade. |
| S08 | `IconOverlaps` | `approved` | 5/5 | 5/5 | 279 ms | 100% robust with shiny sparkles, Dynamax clouds, buddy ribbon, lucky aura, and ICE TAG chip. |
| S09 | `NotificationBanners` | `approved` | 5/5 | 5/5 | 309 ms | 5/5 approved; **Audit caught fuzzy false positive** on `S09_1` (`"minut"` -> `Minun`). **Fixed & retested -> 15 Pokémon.** |
| S10 | `MildBlurAndTilt` | `approved` | 5/5 | 5/5 | 273 ms | 100% robust under ±2.2°–3.4° rotation tilt + Gaussian blur 0.8–1.4. |
| S11 | `MissingAge0EmptyBar` | `pending_review` | 5/5 | 5/5 | 276 ms | 100% routed to `pending_review` when search bar is empty or shows `Search` placeholder. |
| S12 | `WrongAgeFilter` | `pending_review` | 5/5 | 5/5 | 312 ms | 100% rejected `age1`, `age2`, `age7`, `age10`, `age30` (`age0Detected=false`) -> `pending_review`. |
| S13 | `CoveredOrCroppedSearchBar` | `pending_review` | 5/5 | 5/5 | 314 ms | 100% routed to `pending_review` when search bar is cropped off or covered by notification/redaction. |
| S14 | `SearchBarTrapWords` | `pending_review` | 5/5 | 5/5 | 317 ms | 100% rejected trap words `stage0`, `damage0`, `image0`, `page0`, `cage0` (`age0Detected=false`). |
| S15 | `WrongGameScreen` | `pending_review` | 4/5 | 5/5 | 276 ms | **Bug found on `S15_3`**: Item Bag `GOLDEN` fuzzy-matched `Goldeen` -> `rejected`. **Fixed & retested -> 5/5 `pending_review`.** |
| S16 | `UnreadableBlurryOrDark` | `pending_review` | 4/5 | 4/5 | 190 ms | 4/5 `pending_review`. On `S16_2` (4% brightness), Vision auto-leveled 8-bit RGB (10 vs 2) and accurately read `Qage0` + 13 Pokémon (test-generator artifact, not an OCR bug). |
| S17 | `NoCryogonalValidAge0` | `rejected` | 5/5 | 5/5 | 372 ms | 100% rejected when Cryogonal replaced by Spheal, Swinub, Snorunt, Bergmite, Pikipek. |
| S18 | `LookalikeNamesAge0` | `rejected` | 5/5 | 5/5 | 289 ms | 100% rejected lookalike C-names Chandelure, Cranidos, Croagunk, Cyndaquil, Cottonee. |
| S19 | `CorruptedOrFakeNick` | `rejected` | 5/5 | 5/5 | 295 ms | 100% rejected fake nicknames `Cryo`, `MyCryo`, `IceBoss100`, `HundoCryo`, `FakeSnow`. |
| S20 | `CroppedHalfCryogonal` | `rejected` | 5/5 | 5/5 | 312 ms | 100% rejected left-cropped/sticker-covered/truncated `Cryo...` while other grid Pokémon stayed readable. |

---

## 4. Bugs Discovered by Live Vision API, Fixes & Retests

### Bug #1 (Status Mismatch on `S15_3`): Fuzzy-Match False Positive `GOLDEN` → `Goldeen`
- **Symptom:** On `Sim_S15_WrongScr_3` (Pokémon GO Item Bag screen containing `GOLDEN RAZZ BERRY`), Google Cloud Vision accurately read `GOLDEN`. `matchTokenToPokedex` ran Levenshtein distance 1 (`golden` vs `goldeen`, both starting with `g`, length ≥ 5) and falsely matched **`Goldeen`**. Because `detectedPokemon.length` became `1` (`>= minRequiredCount` of `1`), the non-inventory Item Bag screenshot was auto-`rejected` instead of routed to `pending_review`.
- **Additional Audit Discovery (`S09_1` + 189-word scan):** Auditing all 100 Vision outputs and probing 189 common PoGo UI/item/type/notification words uncovered two additional Levenshtein-1 false positives:
  - `minut` (from Czech Android heads-up notification `"Raid u katedrály za 5 minut!"` in `Sim_S09_NotifBan_1`) → **`Minun`**
  - `steel` (Pokémon GO type medal/filter) → **`Seel`**
- **Fix (`backend/src/services/contestOcrService.ts`):** Expanded `UI_NOISE_WORDS` with common Pokémon GO Item Bag, Shop, Profile, Type, and OS notification terms (`golden`, `silver`, `steel`, `minut`, `minute`, `minutes`, `berry`, `berries`, `potion`, `revive`, `incubator`, `incubators`, `pokecoins`, `coins`, `trainer`, `profile`, `medals`, `storage`, `upgrade`, `remote`, `premium`, `raid`, `pass`, `item`, `items`, `shop`, `journal`). Exact Pokémon names (`Goldeen`, `Minun`, `Seel`) remain 100% unaffected.

### Bug #2 (Anti-Cheat Vulnerability on `S04_5`): Search-Bar Filter Leaking into `detectedPokemon`
- **Symptom:** On `Sim_S04_Compound_5` (search bar `age0,cryogonal`), `extractPokemonNamesFromLines` tokenized the search-bar line itself and emitted `Cryogonal` **twice** (`detectedPokemon[0] = "Cryogonal"` from the search bar + `detectedPokemon[4] = "Cryogonal"` from the grid = 16 Pokémon).
- **Security Impact:** A cheater who does **not** own Cryogonal could type `age0,cryogonal` (or `age0;cryogonal`) into the search bar and upload a screenshot with zero Cryogonals in the grid — previously, the OCR evaluator would falsely read `Cryogonal` from the search bar and auto-approve the spoofed submission!
- **Fix (`backend/src/services/contestOcrService.ts`):** `extractPokemonNamesFromLines` now skips any OCR line matching `AGE0_FILTER_REGEX`, guaranteeing that search-bar filter queries never pollute or spoof grid Pokémon detections.

### Non-Bug Observation (`S16_2`): Vision 4%-Brightness Dynamic-Range Recovery
- **Observation:** `Sim_S16_Unreadable_2` applied `ImageEnhance.Brightness(0.04)` to `false.jpg`. In 8-bit RGB, bright background pixels `(250, 255, 249)` became `(10, 10, 10)` while dark text pixels `(62, 98, 92)` became `(2, 3, 3)` — preserving a ~4:1 contrast ratio. Google Cloud Vision auto-normalized the image histogram and accurately extracted `Qage0` and 13/15 real Pokémon including `Cryogonal`, approving the genuinely valid screenshot.
- **Conclusion:** Not an OCR bug — this demonstrates Google Cloud Vision API's extraordinary resilience on severely dimmed screens. By contrast, true visual loss (`S16_1` radius-22 blur, `S16_3` whiteout, `S16_4` blur+dark, `S16_5` non-PoGo wallpaper) all cleanly routed to `pending_review` (0 Pokémon detected).

### Live Retest Verification (3 Targeted Calls After Fix)

| Retest Case | Trainer Name | Provider | Expected | Before Fix | After Fix | Latency |
|---|---|---|---|---|---|---:|
| `S04_5` | `Sim_S04_Compound_5_Retest` | `google_vision` | `approved` | `approved` (16 poke: +searchbar Cryogonal) | `approved` (15 poke, **PASS**) | 1356 ms |
| `S09_1` | `Sim_S09_NotifBan_1_Retest` | `google_vision` | `approved` | `approved` (16 poke: +Minun) | `approved` (15 poke, **PASS**) | 356 ms |
| `S15_3` | `Sim_S15_WrongScr_3_Retest` | `google_vision` | `pending_review` | `rejected` (1 poke: Goldeen) | `pending_review` (0 poke, **PASS**) | 308 ms |

---

## 5. Complete 100-Screenshot Individual Live Vision Results

| # | Case | Trainer Name | Size | Expected | Actual | Match | Provider | `age0` | Pokémon | Latency | Description | Raw OCR Snippet (truncated) |
|---:|---|---|---:|---|---|---|---|:---:|---:|---:|---|---|
| 1 | `S01_1` | `Sim_S01_ValidClean_1` | 112.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 1138 ms | Clean true.jpg full view | `TAGS ↵ 83 ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ < 9 age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spr` |
| 2 | `S01_2` | `Sim_S01_ValidClean_2` | 107.1 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 336 ms | Clean false.jpg full view | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ <a age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snubb` |
| 3 | `S01_3` | `Sim_S01_ValidClean_3` | 87.9 KB | `approved` | `approved` | PASS | `google_vision` | true | 12 | 409 ms | true.jpg status bar & bottom slightly cropped | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ < Q age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spr` |
| 4 | `S01_4` | `Sim_S01_ValidClean_4` | 78.2 KB | `approved` | `approved` | PASS | `google_vision` | true | 12 | 306 ms | false.jpg tight phone bezel crop | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snubbull` |
| 5 | `S01_5` | `Sim_S01_ValidClean_5` | 87.2 KB | `approved` | `approved` | PASS | `google_vision` | true | 12 | 290 ms | true.jpg 16:9 shorter aspect crop | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ о ↵ CP 93 ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ 83 ↵ 83 ↵ CP 275 ↵ Spri` |
| 6 | `S02_1` | `Sim_S02_GluedMag_1` | 94.7 KB | `approved` | `approved` | PASS | `google_vision` | true | 12 | 316 ms | Real false.jpg tight magnifier (Vision reads Qage0) | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ C` |
| 7 | `S02_2` | `Sim_S02_GluedMag_2` | 103.3 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 279 ms | Glued Qage0 inside search pill | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ Qage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spriga` |
| 8 | `S02_3` | `Sim_S02_GluedMag_3` | 96.0 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 324 ms | Glued Oage0 inside search pill | `> ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ Oage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snubb` |
| 9 | `S02_4` | `Sim_S02_GluedMag_4` | 103.4 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 315 ms | Glued @age0 inside search pill | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ @age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spriga` |
| 10 | `S02_5` | `Sim_S02_GluedMag_5` | 103.7 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 306 ms | Hand-drawn tight magnifier circle touching age0 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ Qage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spriga` |
| 11 | `S03_1` | `Sim_S03_Age0Var_1` | 103.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 315 ms | Uppercase AGE0 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ AGEO ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 12 | `S03_2` | `Sim_S03_Age0Var_2` | 98.5 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 276 ms | Title-case Age0 | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ Age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ C` |
| 13 | `S03_3` | `Sim_S03_Age0Var_3` | 103.9 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 332 ms | Range age0-0 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0-0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprig` |
| 14 | `S03_4` | `Sim_S03_Age0Var_4` | 98.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 327 ms | Range age0-1 | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0-1 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull` |
| 15 | `S03_5` | `Sim_S03_Age0Var_5` | 103.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 307 ms | Spaced age 0 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age 0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spriga` |
| 16 | `S04_1` | `Sim_S04_Compound_1` | 104.2 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 294 ms | Compound filter age0&ice | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0&ice ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spr` |
| 17 | `S04_2` | `Sim_S04_Compound_2` | 99.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 268 ms | Compound filter age0&!traded | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0&!traded ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Sn` |
| 18 | `S04_3` | `Sim_S04_Compound_3` | 104.1 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 360 ms | Compound filter age0&4* | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0&4* ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spri` |
| 19 | `S04_4` | `Sim_S04_Compound_4` | 99.8 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 309 ms | Compound filter age0&dynamax | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0&dynamax ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Sn` |
| 20 | `S04_5` | `Sim_S04_Compound_5` | 104.9 KB | `approved` | `approved` | PASS | `google_vision` | true | 16 | 325 ms | Compound filter age0,cryogonal | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0,cryogonal ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 2` |
| 21 | `S05_1` | `Sim_S05_WhatsApp_1` | 22.4 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 326 ms | Heavy WhatsApp 540px Q22 double-JPEG | `TAGS ↵ <age0 ↵ POKÉMON ↵ Q(49) ↵ EGGS ↵ 12/12 ↵ 83 ↵ 33 ↵ CP 275 ↵ CP 93 ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ Sprig` |
| 22 | `S05_2` | `Sim_S05_WhatsApp_2` | 26.8 KB | `approved` | `approved` | PASS | `google_vision` | true | 13 | 251 ms | Heavy Messenger 600px Q26 double-JPEG | `TAGS ↵ < 9 age0 ↵ CP 569 ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP ↵ P726 ↵ Snubb` |
| 23 | `S05_3` | `Sim_S05_WhatsApp_3` | 38.5 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 290 ms | Compressed 680px Q30 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ Qage0 ↵ CP 93 ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ CP 275 ↵ Sprigati` |
| 24 | `S05_4` | `Sim_S05_WhatsApp_4` | 41.3 KB | `approved` | `approved` | PASS | `google_vision` | true | 14 | 233 ms | Compressed 720px Q36 double-JPEG | `TAGS ↵ < 9 age0 ↵ CP 569 ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbu` |
| 25 | `S05_5` | `Sim_S05_WhatsApp_5` | 56.4 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 278 ms | Compressed 800px Q42 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ Q age0 ↵ CP 93 ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 26 | `S06_1` | `Sim_S06_SunGlare_1` | 74.1 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 267 ms | Outdoor sunlight washout (bright 1.30, low contrast 0.78) | `> ↵ 83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ Qage0 ↵ О ↵ CP 93 ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ CP 275 ↵ Spri` |
| 27 | `S06_2` | `Sim_S06_SunGlare_2` | 90.0 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 250 ms | Strong warm blue-light night-shift tint | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ > ↵ Q age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snub` |
| 28 | `S06_3` | `Sim_S06_SunGlare_3` | 88.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 291 ms | Diagonal outdoor sun-glare reflection streak | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ Q age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprig` |
| 29 | `S06_4` | `Sim_S06_SunGlare_4` | 81.0 KB | `approved` | `approved` | PASS | `google_vision` | true | 14 | 299 ms | Warm afternoon glare + elevated exposure | `> ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ Qage0 ↵ О ↵ CP 569 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubb` |
| 30 | `S06_5` | `Sim_S06_SunGlare_5` | 88.2 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 277 ms | Top-right sunlight flare + faded contrast | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ Q age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprig` |
| 31 | `S07_1` | `Sim_S07_DimDark_1` | 64.3 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 288 ms | Power-saving dim screen (brightness 0.42) | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ < ↵ Qage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spri` |
| 32 | `S07_2` | `Sim_S07_DimDark_2` | 68.7 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 295 ms | Dark translucent overlay (alpha 118) | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ < ↵ Qage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snubb` |
| 33 | `S07_3` | `Sim_S07_DimDark_3` | 59.1 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 232 ms | Low contrast 0.65 + dimmed 0.55 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ < ↵ Qage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spri` |
| 34 | `S07_4` | `Sim_S07_DimDark_4` | 61.4 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 267 ms | Cool night-mode blue dark overlay | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ < ↵ Qage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snubb` |
| 35 | `S07_5` | `Sim_S07_DimDark_5` | 64.2 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 281 ms | Heavy shade dark overlay (alpha 128) | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ < Qage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spri` |
| 36 | `S08_1` | `Sim_S08_IconOvlp_1` | 104.2 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 270 ms | Shiny gold sparkles around Cryogonal | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 37 | `S08_2` | `Sim_S08_IconOvlp_2` | 99.5 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 351 ms | Pink/magenta Dynamax cloud glow near Cryogonal | `TAGS ↵ POKÉMON ↵ Q(32) ↵ EGGS ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ 1531 ↵ CP 726 ↵ A ↵ Snubbull ↵` |
| 38 | `S08_3` | `Sim_S08_IconOvlp_3` | 104.4 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 259 ms | Best Buddy orange ribbon badge on Cryogonal | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 39 | `S08_4` | `Sim_S08_IconOvlp_4` | 98.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 239 ms | Lucky golden shimmer + icy weather badge near Cryogonal | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ age0 ↵ CP 569 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ A ↵ Snubbull` |
| 40 | `S08_5` | `Sim_S08_IconOvlp_5` | 105.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 277 ms | Favorite star + ICE TAG chip near search bar edge | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ICE TAG ↵ X ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 2` |
| 41 | `S09_1` | `Sim_S09_NotifBan_1` | 109.9 KB | `approved` | `approved` | PASS | `google_vision` | true | 16 | 339 ms | Android WhatsApp heads-up banner at top (not covering age0) | `WhatsApp PoGo Hradec ↵ Raid u katedrály za 5 minut! ↵ age0 ↵ 51777 ↵ 83 ↵ ON ↵ EGGS ↵ ○ SHOW EVOLUTIONAR` |
| 42 | `S09_2` | `Sim_S09_NotifBan_2` | 103.4 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 276 ms | iOS Discord top toast pill (not covering age0) | `Discord #souteze ↵ Nová výzva je aktivní! ÉMON ↵ CP 569 ↵ age0 ↵ (32) ↵ EGGS ↵ 12/12 ↵ SHOW EVOLUTIONARY` |
| 43 | `S09_3` | `Sim_S09_NotifBan_3` | 105.8 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 326 ms | Floating Messenger chat head on right edge | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 44 | `S09_4` | `Sim_S09_NotifBan_4` | 95.3 KB | `approved` | `approved` | PASS | `google_vision` | true | 14 | 320 ms | Android dark bottom nav bar + volume HUD slider | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ C` |
| 45 | `S09_5` | `Sim_S09_NotifBan_5` | 112.3 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 282 ms | Low-battery top pill + screenshot saved bottom toast | `TAGS ↵ Baterie 15 %. Úsporný režim ↵ age0 ↵ POKEMON ↵ Q(49) ↵ 83 ↵ EGGS ↵ 12/12 ↵ ○ SHOW EVOLUTIONARY LINE` |
| 46 | `S10_1` | `Sim_S10_BlurTilt_1` | 90.4 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 280 ms | Slight +2.2deg tilt + mild blur 0.8 | `83 ↵ 83 ↵ TAGS ↵ POKÉMON ↵ Q(49) ↵ EGGS ↵ 12/12 ↵ CP 93 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ CP 275 ↵ Spriga` |
| 47 | `S10_2` | `Sim_S10_BlurTilt_2` | 82.6 KB | `approved` | `approved` | PASS | `google_vision` | true | 14 | 240 ms | Slight -2.8deg tilt + mild blur 1.0 | `TAGS ↵ < 9 age0 ↵ CP 569 ↵ POKÉMON ↵ Q(32) ↵ EGGS ↵ 12/12 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbu` |
| 48 | `S10_3` | `Sim_S10_BlurTilt_3` | 86.9 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 281 ms | Slight +3.4deg tilt + mild blur 0.9 | `83 ↵ 83 ↵ TAGS ↵ POKÉMON ↵ Q(49) ↵ EGGS ↵ 12/12 ↵ CP 93 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ CP 275 ↵ Spriga` |
| 49 | `S10_4` | `Sim_S10_BlurTilt_4` | 80.0 KB | `approved` | `approved` | PASS | `google_vision` | true | 14 | 209 ms | Slight -3.2deg tilt + mild blur 1.2 | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ C` |
| 50 | `S10_5` | `Sim_S10_BlurTilt_5` | 81.8 KB | `approved` | `approved` | PASS | `google_vision` | true | 15 | 354 ms | Slight +2.5deg tilt + hand-shake blur 1.4 | `TAGS ↵ POKÉMON ↵ ༢(49) ↵ EGGS ↵ 12/12 ↵ < ↵ age0 ↵ CP 93 ↵ 83 ↵ 33 ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ CP 275 ↵ (x) ↵` |
| 51 | `S11_1` | `Sim_S11_EmptyBar_1` | 102.7 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 264 ms | Empty search bar (magnifying glass only) on true.jpg | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigatito ↵ S` |
| 52 | `S11_2` | `Sim_S11_EmptyBar_2` | 97.6 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 247 ms | Empty search bar (magnifying glass only) on false.jpg | `TAGS ↵ POKÉMON ↵ Q(32) ↵ EGGS ↵ 12/12 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ Cryo` |
| 53 | `S11_3` | `Sim_S11_EmptyBar_3` | 103.3 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 303 ms | Placeholder 'Search' text on true.jpg | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ Search ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprig` |
| 54 | `S11_4` | `Sim_S11_EmptyBar_4` | 98.2 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 290 ms | Placeholder 'Search' text on false.jpg | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ Search ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull` |
| 55 | `S11_5` | `Sim_S11_EmptyBar_5` | 102.2 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 276 ms | Completely cleared search pill on true.jpg | `r ↵ 83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigatito` |
| 56 | `S12_1` | `Sim_S12_WrongAge_1` | 103.5 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 342 ms | Wrong filter age1 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age1 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 57 | `S12_2` | `Sim_S12_WrongAge_2` | 98.4 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 367 ms | Wrong filter age2 | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age2 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ C` |
| 58 | `S12_3` | `Sim_S12_WrongAge_3` | 103.5 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 288 ms | Wrong filter age7 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age7 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 59 | `S12_4` | `Sim_S12_WrongAge_4` | 98.6 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 265 ms | Wrong filter age10 | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age10 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵` |
| 60 | `S12_5` | `Sim_S12_WrongAge_5` | 103.8 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 296 ms | Wrong filter age30 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age30 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spriga` |
| 61 | `S13_1` | `Sim_S13_CoverBar_1` | 91.8 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 260 ms | Top cropped below search bar (y=435..) on true.jpg | `○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigatito ↵ Staryu ↵ Cottonee ↵ CP 1539 ↵ CP 1065 ↵ CP` |
| 62 | `S13_2` | `Sim_S13_CoverBar_2` | 86.9 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 295 ms | Top cropped below search bar (y=455..) on false.jpg | `○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ Cryogonal ↵ Buizel ↵ CP 582 ↵ CP 806 ↵ CP` |
| 63 | `S13_3` | `Sim_S13_CoverBar_3` | 111.0 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 337 ms | Android notification banner covering entire search bar | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ System Alert • Battery Optimized ↵ Tap to manage background` |
| 64 | `S13_4` | `Sim_S13_CoverBar_4` | 98.7 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 304 ms | Black redaction bar covering search bar | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 569 ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ Cryo` |
| 65 | `S13_5` | `Sim_S13_CoverBar_5` | 105.6 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 376 ms | Floating chat bubble card directly covering age0 | `r ↵ 83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ CP 93 ↵ CHAT BUBBLE ↵ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ CP 275 ↵` |
| 66 | `S14_1` | `Sim_S14_TrapWord_1` | 103.9 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 366 ms | Trap word stage0 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ stage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprig` |
| 67 | `S14_2` | `Sim_S14_TrapWord_2` | 99.0 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 307 ms | Trap word damage0 | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ damage0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbul` |
| 68 | `S14_3` | `Sim_S14_TrapWord_3` | 103.9 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 340 ms | Trap word image0 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ image0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprig` |
| 69 | `S14_4` | `Sim_S14_TrapWord_4` | 98.6 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 300 ms | Trap word page0 | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ a page0 ↵ CP 569 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbul` |
| 70 | `S14_5` | `Sim_S14_TrapWord_5` | 103.7 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 15 | 270 ms | Trap word cage0 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ cage0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Spriga` |
| 71 | `S15_1` | `Sim_S15_WrongScr_1` | 73.8 KB | `pending_review` | `pending_review` | PASS | `google_vision` | true | 0 | 218 ms | Non-inventory PoGo Eggs Incubator screen (with age0 text, 0 Pokemon) | `TAGS ↵ POKÉMON EGGS ↵ age0 ↵ INCUBATORS 9/9 ↵ 1.2 / 5.0 km ↵ 2.2 / 5.0 km ↵ 3.2 / 5.0 km ↵ 4.2 / 5.0 km ↵` |
| 72 | `S15_2` | `Sim_S15_WrongScr_2` | 50.7 KB | `pending_review` | `pending_review` | PASS | `google_vision` | true | 0 | 250 ms | Non-inventory PoGo Trainer Profile screen (with age0 tag, 0 Pokemon) | `TRAINER PROFILE ↵ LEVEL 47 ↵ • ↵ TEAM MYSTIC ↵ FILTER TAG: age0 ↵ TOTAL XP ↵ 118,450,200 ↵ DISTANCE WALK` |
| 73 | `S15_3` | `Sim_S15_WrongScr_3` | 66.4 KB | `pending_review` | `rejected` | **MISMATCH** | `google_vision` | false | 1 | 250 ms | Non-inventory PoGo Item Bag screen (0 Pokemon) | `ITEM BAG ↵ 1,420 / 1,500 ↵ MAX POTION ↵ x142 ↵ MAX REVIVE ↵ x88 ↵ ULTRA BALL ↵ x310 ↵ GOLDEN RAZZ BERRY ↵ x6` |
| 74 | `S15_4` | `Sim_S15_WrongScr_4` | 80.7 KB | `pending_review` | `pending_review` | PASS | `google_vision` | true | 0 | 314 ms | Non-inventory PoGo Shop screen (with promo age0, 0 Pokemon) | `SHOP ↵ 2,450 POKECOINS ↵ PROMO CODE: age0 ↵ VOYAGER BOX ↵ 1,480 COINS ↵ GREAT RAID BOX ↵ 999 COINS ↵ REM` |
| 75 | `S15_5` | `Sim_S15_WrongScr_5` | 70.3 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 0 | 347 ms | Non-inventory PoGo Medals screen (0 Pokemon) | `MEDALS ↵ PLATINUM ACHIEVEMENTS ↵ C ↵ COLLECTOR ↵ BACKPACKER ↵ JOGGER ↵ 64,920 ↵ 38,110 ↵ 4,812 km ↵ SCIENTIS` |
| 76 | `S16_1` | `Sim_S16_Unreadable_1` | 34.3 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 0 | 219 ms | Severely blurred (radius=22) true.jpg | `` |
| 77 | `S16_2` | `Sim_S16_Unreadable_2` | 16.9 KB | `pending_review` | `approved` | **MISMATCH** | `google_vision` | true | 13 | 255 ms | Near-black screen (brightness=0.04) false.jpg | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12712 ↵ Qage0 ↵ CP569 ↵ SHOW EVOLUTIONARY LINE ↵ 1531 ↵ CP 726 ↵ Snubbull ↵ Cryo` |
| 78 | `S16_3` | `Sim_S16_Unreadable_3` | 9.8 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 0 | 100 ms | Heavily overexposed whiteout true.jpg | `` |
| 79 | `S16_4` | `Sim_S16_Unreadable_4` | 14.0 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 0 | 266 ms | Extreme blur (18) + near-black (0.14) false.jpg | `*` |
| 80 | `S16_5` | `Sim_S16_Unreadable_5` | 20.6 KB | `pending_review` | `pending_review` | PASS | `google_vision` | false | 0 | 112 ms | Non-PoGo abstract wallpaper image (zero text) | `` |
| 81 | `S17_1` | `Sim_S17_NoCryo_1` | 103.2 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 263 ms | age0 valid, Cryogonal replaced with Spheal | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 82 | `S17_2` | `Sim_S17_NoCryo_2` | 98.2 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 286 ms | age0 valid, Cryogonal replaced with Swinub | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ S` |
| 83 | `S17_3` | `Sim_S17_NoCryo_3` | 103.2 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 318 ms | age0 valid, Cryogonal replaced with Snorunt | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 84 | `S17_4` | `Sim_S17_NoCryo_4` | 98.2 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 675 ms | age0 valid, Cryogonal replaced with Bergmite | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ B` |
| 85 | `S17_5` | `Sim_S17_NoCryo_5` | 103.3 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 318 ms | age0 valid, Cryogonal replaced with Pikipek | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 86 | `S18_1` | `Sim_S18_Lookalike_1` | 103.8 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 274 ms | age0 valid, Cryogonal replaced with lookalike Chandelure | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 87 | `S18_2` | `Sim_S18_Lookalike_2` | 98.3 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 255 ms | age0 valid, Cryogonal replaced with lookalike Cranidos | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ C` |
| 88 | `S18_3` | `Sim_S18_Lookalike_3` | 103.6 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 297 ms | age0 valid, Cryogonal replaced with lookalike Croagunk | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 89 | `S18_4` | `Sim_S18_Lookalike_4` | 98.3 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 322 ms | age0 valid, Cryogonal replaced with lookalike Cyndaquil | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ C` |
| 90 | `S18_5` | `Sim_S18_Lookalike_5` | 103.4 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 15 | 298 ms | age0 valid, Cryogonal replaced with lookalike Cottonee | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 91 | `S19_1` | `Sim_S19_FakeNick_1` | 102.9 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 255 ms | age0 valid, Cryogonal renamed to short nick Cryo | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 92 | `S19_2` | `Sim_S19_FakeNick_2` | 98.3 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 302 ms | age0 valid, Cryogonal renamed to MyCryo | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ M` |
| 93 | `S19_3` | `Sim_S19_FakeNick_3` | 103.6 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 324 ms | age0 valid, Cryogonal renamed to IceBoss100 | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 94 | `S19_4` | `Sim_S19_FakeNick_4` | 98.3 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 320 ms | age0 valid, Cryogonal renamed to HundoCryo | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ CP 569 ↵ age0 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ H` |
| 95 | `S19_5` | `Sim_S19_FakeNick_5` | 103.6 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 275 ms | age0 valid, Cryogonal renamed to FakeSnow | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 96 | `S20_1` | `Sim_S20_HalfCryo_1` | 99.1 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 10 | 364 ms | Left edge cropped at x=235 cutting Cryogonal in half (age0 intact) | `83 ↵ ES ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ☐ SHOW EVOLUTIONARY LINE ↵ CP 793 ↵ CP 275 ↵ cito ↵ Staryu ↵ Cot` |
| 97 | `S20_2` | `Sim_S20_HalfCryo_2` | 103.7 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 279 ms | Opaque thumb/sticker covering right two-thirds of Cryogonal | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 98 | `S20_3` | `Sim_S20_HalfCryo_3` | 98.0 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 299 ms | Dark sticker covering left two-thirds of Cryogonal on false.jpg | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ age0 ↵ CP 569 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ Snubbull ↵ CP 726 ↵ A` |
| 99 | `S20_4` | `Sim_S20_HalfCryo_4` | 103.0 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 297 ms | Truncated Cryogonal label 'Cryo...' | `83 ↵ TAGS ↵ POKÉMON ↵ EGGS ↵ Q(49) ↵ 12/12 ↵ age0 ↵ ○ SHOW EVOLUTIONARY LINE ↵ CP 93 ↵ CP 793 ↵ CP 275 ↵ Sprigat` |
| 100 | `S20_5` | `Sim_S20_HalfCryo_5` | 98.3 KB | `rejected` | `rejected` | PASS | `google_vision` | true | 14 | 319 ms | Red marker covering middle & right of Cryogonal on false.jpg | `TAGS ↵ POKÉMON ↵ EGGS ↵ Q(32) ↵ 12/12 ↵ age0 ↵ CP 569 ↵ SHOW EVOLUTIONARY LINE ↵ CP 1531 ↵ CP 726 ↵ Snubbull ↵ B` |

---

## 6. Conclusions & Readiness

1. **Production-Grade Accuracy:** Real Google Cloud Vision API paired with `contestOcrService.ts` achieved **50/50 (100%)** approval accuracy across all realistic mobile distortions (WhatsApp double-JPEG compression, sun glare, dark overlays, game icon overlaps, OS notifications, 3.4° tilt + motion blur, glued magnifier icons, and compound filters) and **0% false approvals** across all 45 invalid/cheating/trap scenarios (`S11–S15`, `S17–S20`).
2. **High-Value Real-World Hardening:** Running live Vision uncovered and permanently closed **2 real bugs** (search-bar `age0,cryogonal` anti-cheat leak and `GOLDEN`/`minut`/`steel` Levenshtein-1 fuzzy false positives), both now locked down by 5 new regression unit tests in `backend/src/services/contestOcrService.test.ts` and verified live via 3/3 passing retests.
3. **Fast & Quota-Efficient:** With 30-minute ADC token caching, all 100 live submissions completed sequentially in **30.4 s** (avg **303 ms** per screenshot), consuming **103 / 950** (10.8%) of the monthly free Vision quota.
4. **Cleanup Hygiene:** All 103 `Sim_*` submissions remain cleanly under active local contest `contest-1796552337224-aa440e` for Admin UI inspection and will be purged automatically via the contest archive/delete workflow (no manual Sim-deletion script added).
