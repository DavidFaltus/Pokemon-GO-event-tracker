# Odhad nákladů na Google Gemini API — PoGo Events Tracker (`pogoevents.app`)

Tento dokument přináší podrobnou finanční a technickou analýzu provozu **Google Gemini API (Paid Tier)** pro čistou, 100 % monetizovatelnou redakční a datovou pipeline portálu **pogoevents.app** (náhrada za `ScrapedDuck`, `LeekDuck`, `Pokémon GO Hub` a doslovné texty z `PokeMiners`).

> **Shrnutí pro rychlé rozhodnutí (Executive Summary):**
> - **Běžný měsíční provoz (pravidelný ingest + 4jazyčné redakční texty CS/EN/JA/RU):**
>   - **Gemini 2.5 Flash-Lite:** **~$0,06 / měsíc (~1,50 Kč)**
>   - **Doporučený Hybrid (`2.5 Flash` na eventy + `2.5 Flash-Lite` na překlady/enrichment):** **~$0,28–$0,36 / měsíc (~6,50–8,55 Kč)**
>   - **Čistý Gemini 2.5 Flash (vše včetně lehkého uvažování):** **~$0,35–$0,43 / měsíc (~8,15–10,20 Kč)**
> - **Špičkový měsíc (2× provoz — GO Fest / Pokémon GO Tour):** **~$0,71–$1,14 / měsíc (~17–27 Kč)**
> - **Jednorázová migrace Pokédexu & PoGoDle (1 025 Pokémonů + 150–185 forem, 4 jazyky):**
>   - **Batch API (50 % sleva):** **$0,18 (~4,30 Kč)** na `2.5 Flash-Lite` | **$1,04–$1,07 (~25 Kč)** na `2.5 Flash` *(extra-hluboká SEO varianta: **$1,52–$1,57 / ~36–37 Kč**)*
>   - **Standardní synchronní API:** **$0,36–$0,37 (~8,50 Kč)** na `2.5 Flash-Lite` | **$2,08–$2,14 (~50 Kč)** na `2.5 Flash`
> - **Doporučení:** Pro produkční monetizovaný web s **Google AdSense** používejte výhradně **Paid Tier** a **hybridní strategii** (`gemini-2.5-flash` pro extrakci oficiálních článků a redakční shrnutí, `gemini-2.5-flash-lite` pro jednoduché překlady/enrichment; pro jednorázový Pokédex `gemini-2.5-flash` přes **Batch API**). Celkové roční náklady na AI budou nižší než cena jedné kávy (**~100–160 Kč / rok**).

---

## 1. Aktuální oficiální ceník Google Gemini API (Paid Tier)

Ceny vycházejí z oficiální dokumentace Google AI for Developers ([ai.google.dev/gemini-api/docs/pricing](https://ai.google.dev/gemini-api/docs/pricing)).  
Pro rozpočtový přepočet do CZK používáme konzervativní plánovací kurz **23,50 Kč / USD** *(střed požadovaného pásma 23–24 Kč/USD; aktuální středový kurz ČNB se pohybuje kolem ~22,3 Kč/USD, takže uvedené částky v Kč mají ~5 % kurzovou rezervu)*.

| Model (API ID) | Stav modelu | Standard Input (text / 1M tok) | Standard Output* (1M tok) | Batch API (-50 % Input / Output) | Context Caching čtení (-90 % Input) | Cena v Kč / 1M tok (Input / Output) |
|---|---|---|---|---|---|---|
| **Gemini 2.5 Flash-Lite** (`gemini-2.5-flash-lite`) | ✅ Aktivní (doporučen pro vysoký objem a překlady) | **$0,10** | **$0,40** | **$0,05 / $0,20** | **$0,01** *(úložiště $1,00 / 1M / hod)* | **2,35 Kč / 9,40 Kč** |
| **Gemini 2.5 Flash** (`gemini-2.5-flash`) | ✅ Aktivní (doporučen pro složitou extrakci a redakční texty) | **$0,30** | **$2,50** | **$0,15 / $1,25** | **$0,03** *(úložiště $1,00 / 1M / hod)* | **7,05 Kč / 58,75 Kč** |
| **Gemini 2.0 Flash** (`gemini-2.0-flash`) | ⛔ **Ukončen (EOL 1. 6. 2026)** | ~~$0,10~~ *(historicky)* | ~~$0,40~~ *(historicky)* | ~~$0,05 / $0,20~~ | ~~$0,025~~ | *Nepoužívat — endpoint vypnut* |

*\*Poznámka k výstupním tokenům (**Thinking Tokens**):* U rodiny **Gemini 2.5** se interní uvažovací tokeny (*thinking / reasoning tokens*) účtují za cenu **Output tokenů** ($2,50 / 1M u Flash, $0,40 / 1M u Flash-Lite). Parametrem `thinkingConfig: { thinkingBudget: 0 }` (pro jednoduché překlady či přepisy) nebo `thinkingBudget: 512–1024` (pro složité eventové články) lze náklady i latenci přesně řídit.

> [!IMPORTANT]
> **Technické zjištění v aktuálním repozitáři:**
> 1. Soubor `backend/src/ai/aiFallbackIngest.ts` (ř. 111) dosud volá zastaralý model **`gemini-1.5-flash`**. Při migraci je nutné přejít na `gemini-2.5-flash` / `gemini-2.5-flash-lite`.
> 2. Model **`gemini-2.0-flash`** byl Googlem po omezení přístupu (6. 3. 2026) definitivně vypnut k **1. 6. 2026**. Jeho přímým cenovým nástupcem se shodnou cenou ($0,10 / $0,40) je **`gemini-2.5-flash-lite`**, kvalitativním nástupcem pro strukturovanou extrakci je **`gemini-2.5-flash`**.

### Slevy a limity mechanismů Gemini API

1. **Batch API (50 % sleva na Input i Output):**
   - Dostupné výhradně na **Paid Tier**.
   - Asynchronní zpracování (typicky dokončeno v řádu minut až hodin, SLA do 24 h).
   - Ideální pro jednorázové generování 1 175–1 210 Pokédex popisů a budoucí hromadné přegenerování sezónních textů.
2. **Context Caching (až 90 % sleva na opakovaný Input):**
   - **Implicitní caching** funguje automaticky u synchronních volání `gemini-2.5-flash` / `flash-lite`, pokud je sdílený prefix promptu delší než **2 048 tokenů** (bez poplatku za úložiště).
   - **Explicitní caching** (`cachedContent`) stojí navíc **$1,00 / 1M tokenů / hodinu** za uložení — pro náš nízký objem pravidelných volání (35–80/měsíc) se **nevyplatí**.
   - **Důležité omezení:** Explicitní `cachedContent` **nelze kombinovat s Batch API** na Gemini 2.5 (API vrací `400 INVALID_ARGUMENT`). U Batch API proto šetříme seskupením více Pokémonů do jednoho požadavku (*multi-item batching*).

---

## 2. Proč je pro komerční web s AdSense nutný Paid Tier (nikoliv Free Tier)

| Kritérium | Free Tier | Paid Tier (Doporučeno) |
|---|---|---|
| **Využití dat k trénování modelů Google** | ⚠️ **ANO** — prompty i výstupy mohou být použity ke zlepšování produktů Google a lidské revizi | ✅ **NE** — data nejsou používána k trénování modelů (komerční ochrana soukromí & GDPR) |
| **Limity požadavků (RPM / RPD)** | Nízké limity (snadné `429 Resource Exhausted` při nárazovém buildu nebo vydání více článků) | Vysoké produkční kvóty (stovky až tisíce RPM) |
| **Batch API (50 % sleva)** | ❌ Nedostupné | ✅ Dostupné |
| **Náklady v našem scénáři** | $0 | **~2–10 Kč / měsíc** (zanedbatelná položka oproti příjmům z AdSense) |

---

## 3. Audit reálného zatížení projektu (`pogoevents.app`)

Na základě přímé inspekce souborů `backend/src/ai/aiFallbackIngest.ts`, `backend/src/scraper.ts`, `backend/src/index.ts`, `backend/src/scripts/generatePokedexDescriptions.ts`, `frontend/src/data/pokedexCatalog.json`, `frontend/src/data/descriptions/*.json` a `DATA_SOURCES_AUDIT_AND_MIGRATION_PLAN.md`:

### A. Pravidelný měsíční ingest oficiálních Pokémon GO News (`pokemongo.com/en/news`)
- **Reálný objem článků:** Oficiální blog publikuje typicky **20–35 článků měsíčně** (`Monthly Content Update`, 1–2× `Community Day`, 4–5 tematických eventů, `GO Pass`, `Raid / Hatch / Research Day`, `Max Battles / Gigantamax`, `GO Battle League` a sezónní oznámení).
- **Aktualizace článků & opakované pokusy (retries):** Započítáváme rezervu **+20–25 %** na opravy ze strany Nianticu/Scopely (změna textu článku po vydání) a případný retry při validaci JSON schématu.
  - **Nízký měsíc (Low):** 20 článků + 3 aktualizace/retry = **23 volání**
  - **Typický měsíc (Typical):** 28 článků + 7 aktualizací/retry = **35 volání**
  - **Vysoký měsíc (High):** 35 článků + 10 aktualizací/retry = **45 volání**
- **Průměrný objem tokenů na 1 volání (po očištění HTML na čistý text/Markdown):**
  - **Input (~4 000 tokenů):** ~1 200 tokenů system prompt + přísné JSON schema (`bonuses`, `debuts`, `spawns`, `eggs`, `research`, `raids`, `featuredAttacks`, `maxBattles` + redakční pole) + ~2 800 tokenů očištěný text článku (6–12 KB čistého textu).
  - **Output (~2 500 tokenů bez thinking / ~3 500 tokenů s lehkým thinkingem):**
    - Strukturovaný JSON faktů: ~900 tokenů
    - Originální 4jazyčné redakční shrnutí a taktické tipy (**EN ~250, CS ~350, JA ~350, RU ~350** — čeština, japonština a cyrilice spotřebují ~1,3–1,5× více tokenů než angličtina): ~1 300 tokenů
    - Rezerva pro delší články (`Monthly Content Update`): +300 tokenů → **2 500 output tokenů**
    - S lehkým uvažováním na složité termíny/mechaniky (`thinkingBudget: 1024`): **+1 000 output tokenů → 3 500 celkem**.

### B. Pravidelné měsíční aktualizace Raidů, Eventů, Research, Rocket & překladové obohacení
- **Rozsah:** Nové taktické popisky 5★/Mega/Shadow raid bossů, překlady a lokalizace sezónních či eventových Field Research úkolů do CS/JA/RU, aktualizace Team GO Rocket sestav (4× ročně) a manuální/komunitní obohacení z Admin panelu.
- **Objem volání:** **15 volání (Low)** / **25 volání (Typical)** / **35 volání (High)**.
- **Průměrný objem tokenů na 1 volání:** **1 500 Input tokenů** + **1 200 Output tokenů**.

### C. Jednorázová migrace: Originální 4jazyčné Pokédex & PoGoDle popisy
- **Přesná čísla z repozitáře:**
  - `frontend/src/data/pokedexCatalog.json`: **1 024 základních druhů** *(s Pecharuntem #1025 celkem **1 025 základních Pokémonů**)*.
  - `frontend/src/data/descriptions/*.json`: aktuálně **185 unikátních popisů forem** (Mega, Primal, Alolan, Galarian, Hisuian, Paldean, Origin, Fusion, Gigantamax) → celkem **1 209 unikátních popisů** *(v zadání odhadováno ~1 025 + ~150 = **1 175 záznamů**; v tabulce níže uvádíme oba rozsahy: **1 175** i plných **1 210** aktuálních záznamů v repu + **10 % rezervu** na přegenerování/QA)*.
- **Dávkování (5 záznamů na 1 API požadavek):**
  - 1 210 záznamů = **242 požadavků** (+10 % rezerva = ~266 požadavků / 1 331 efektivních záznamů).
  - **Input na 1 záznam (~360 tokenů):** ~180 tokenů strukturovaná fakta o Pokémonovi (názvy, typy, generace, Pokémon GO base stats ATK/DEF/HP, nejlepší útoky, PvE/PvP tier, PoGoDle atributy) + ~180 tokenů podíl sdíleného system promptu (900 tok / 5 ks).
  - **Output na 1 záznam:**
    - **Standardní bohatý popis (~600 output tokenů):** 100 % originální redakční Pokédex popis (~45–65 slov) + taktický PvE/PvP verdikt + PoGoDle nápověda ve **všech 4 jazycích (EN/CS/JA/RU)** + JSON struktura. *(Výrazně bohatší než současných ~135 znaků z PokeMiners!)*
    - **Extra-hluboký AdSense SEO popis (~900 output tokenů):** delší 2–3odstavcový taktický profil v každém ze 4 jazyků pro maximální unikátnost a hodnotu stránky před schvalováním Google AdSense.

---

## 4. Měsíční provozní náklady (Low / Typical / High / 2× Růst)

### Přehled spotřeby tokenů za měsíc

| Scénář | News ingest (volání) | Raid/Research/Rocket enrichment (volání) | Celkem Input tokenů | Celkem Output tokenů (bez thinking) | Celkem Output tokenů (s lehkým thinkingem na News) |
|---|---:|---:|---:|---:|---:|
| **Nízký měsíc (Low)** | 23 | 15 | 114 500 | 75 500 | 98 500 |
| **Typický měsíc (Typical)** | 35 | 25 | 177 500 | 117 500 | 152 500 |
| **Vysoký měsíc (High)** | 45 | 35 | 232 500 | 154 500 | 199 500 |
| **Špička / 2× Růst (GO Fest / Tour)** | 90 | 70 | 465 000 | 309 000 | 399 000 |

### Srovnání měsíční ceny podle modelu (USD + přibližná cena v CZK při 23,50 Kč/USD)

| Scénář | Gemini 2.5 Flash-Lite *(vše)* | ⭐ **Doporučený Hybrid** *(2.5 Flash na News + Flash-Lite na enrichment)* | Gemini 2.5 Flash *(vše, `thinkingBudget: 0`)* | Gemini 2.5 Flash *(vše, s lehkým thinkingem)* |
|---|---|---|---|---|
| **Nízký měsíc (Low)** | **$0,04** (~0,98 Kč) | **$0,18–$0,24** (~4,25–5,60 Kč) | **$0,22** (~5,24 Kč) | **$0,28** (~6,59 Kč) |
| **Typický měsíc (Typical)** | **$0,06** (~1,52 Kč) | **$0,28–$0,36** (~6,50–8,55 Kč) | **$0,35** (~8,15 Kč) | **$0,43** (~10,21 Kč) |
| **Vysoký měsíc (High)** | **$0,09** (~2,00 Kč) | **$0,36–$0,47** (~8,40–11,04 Kč) | **$0,46** (~10,72 Kč) | **$0,57** (~13,36 Kč) |
| **Špička / 2× Růst (GO Fest / Tour)** | **$0,17** (~4,00 Kč) | **$0,71–$0,94** (~16,79–22,08 Kč) | **$0,91** (~21,43 Kč) | **$1,14** (~26,72 Kč) |
| **Odhad za celý rok (10× Typical + 2× High)** | **~$0,82 / rok** (~19 Kč) | **~$3,50–$4,58 / rok** (~82–108 Kč) | **~$4,38 / rok** (~103 Kč) | **~$5,48 / rok** (~129 Kč) |

> [!NOTE]
> I při **dvojnásobném růstu provozu** (měsíce s globálním GO Festem, GO Tourem a velkými sezónními změnami) zůstávají měsíční náklady na Google Gemini API **pod $1,15 (~27 Kč)**!

---

## 5. Jednorázová migrace: 4jazyčné Pokédex & PoGoDle popisy (Standard vs. Batch API)

Všechny kalkulace již obsahují **+10 % provozní rezervu** na případné opakování nevalidního JSONu nebo dodatečnou redakční revizi. Doporučený způsob je dávkování po **5 Pokémonech na 1 požadavek** a odeslání přes **Batch API (-50 % sleva)**.

### Varianta A: 1 175 záznamů (1 025 základních + 150 hlavních forem; s +10 % rezervou = 1 293 efektivních záznamů)

| Konfigurace & hloubka popisů | Tokeny (Input / Output) | Standard API (USD / Kč) | ⭐ **Batch API -50 % (USD / Kč)** |
|---|---|---|---|
| **Gemini 2.5 Flash-Lite** — standardní bohatý popis (600 out/ks) | 465k / 776k | $0,36 (8,39 Kč) | **$0,18 (4,19 Kč)** |
| **Gemini 2.5 Flash-Lite** — extra-hluboký SEO popis (900 out/ks) | 465k / 1,16M | $0,51 (12,03 Kč) | **$0,26 (6,02 Kč)** |
| **Gemini 2.5 Flash** — standardní bohatý popis (600 out/ks, bez thinking) | 465k / 776k | $2,08 (48,86 Kč) | **$1,04 (24,43 Kč)** |
| **Gemini 2.5 Flash** — extra-hluboký SEO popis (900 out/ks, bez thinking) | 465k / 1,16M | $3,05 (71,65 Kč) | **$1,52 (35,82 Kč)** |

### Varianta B: 1 210 záznamů (přesný aktuální stav repozitáře: 1 024 základních + 185 forem; s +10 % rezervou = 1 331 efektivních záznamů)

| Konfigurace & hloubka popisů | Tokeny (Input / Output) | Standard API (USD / Kč) | ⭐ **Batch API -50 % (USD / Kč)** |
|---|---|---|---|
| **Gemini 2.5 Flash-Lite** — standardní bohatý popis (600 out/ks) | 479k / 799k | $0,37 (8,63 Kč) | **$0,18 (4,32 Kč)** |
| **Gemini 2.5 Flash-Lite** — extra-hluboký SEO popis (900 out/ks) | 479k / 1,20M | $0,53 (12,38 Kč) | **$0,26 (6,19 Kč)** |
| ⭐ **Gemini 2.5 Flash** — standardní bohatý popis (600 out/ks, bez thinking) | 479k / 799k | $2,14 (50,30 Kč) | **$1,07 (25,15 Kč)** |
| ⭐ **Gemini 2.5 Flash** — extra-hluboký SEO popis (900 out/ks, bez thinking) | 479k / 1,20M | $3,14 (73,75 Kč) | **$1,57 (36,88 Kč)** |

*(Pro srovnání: bez dávkování 5 ks/request — tedy 1 Pokémon na 1 požadavek — vzroste počet vstupních tokenů na ~1,44M, což u `2.5 Flash` Batch API zvýší cenu jen o ~$0,14 na **$1,21 / 28,53 Kč**. Dávkování 5 ks/request navíc zjednodušuje orchestraci a zrychluje běh.)*

**Doporučení pro Pokédex migraci:** Použít **`gemini-2.5-flash` přes Batch API** s nastaveným `thinkingBudget: 0` (u popisného a taktického psaní ze strukturovaných statistik není hluboký reasoning nutný). Za jednorázových **~25–37 Kč** získáte špičkovou jazykovou kvalitu v češtině, angličtině, japonštině i ruštině bez strojových neobratností, což přímo pomáhá schválení **Google AdSense**.

---

## 6. Praktická doporučení pro optimalizaci a ochranu před nechtěnými náklady

### 1. KRITICKÉ: Deduplikace přes `ETag` / `If-Modified-Since` + `SHA-256` hash obsahu
V současném `backend/src/index.ts` (ř. 369–395 a 2176) běží cron každé **3 hodiny** a expirace cache detailů (`DETAIL_CACHE_TTL`) je nastavena na **6 hodin**.
> [!WARNING]
> **Riziko bez deduplikace (Anti-pattern):** Pokud by se AI extraktor volal pokaždé po vypršení 6hodinové cache pro ~12 aktivních/nadcházejících eventů, znamenalo by to **~1 440 zbytečných AI volání měsíčně**. Při posílání neočištěného 15 KB HTML by měsíční účet vyskočil z **~10 Kč** na **$15,50 (~364 Kč)** — tedy **35–45× dráž** za zcela zbytečné opakování stejného textu!

**Řešení:**
- Před stažením článku z `pokemongo.com/en/news` posílat HTTP hlavičky `If-None-Match` (`ETag`) a `If-Modified-Since` → při `304 Not Modified` neproběhne žádné parsování ani AI volání.
- Z očištěného textu článku spočítat `SHA-256` hash a uložit jej k záznamu eventu v `dataStore`.
- **Gemini API volat výhradně tehdy, když je URL nová nebo se změnil `SHA-256` hash očištěného textu** (případně při ručním tlačítku *„Znovu extrahovat“* v Admin panelu).

### 2. Agresivní očištění HTML před odesláním do LLM (HTML → čistý text / Markdown)
V současném `backend/src/ai/aiFallbackIngest.ts` (ř. 72–76 a 107) funkce `cleanHtmlForAiIngest()` vrací `.html()` (včetně všech `<div>`, `class="..."`, `data-*` atributů a vnořených tagů) oříznuté na 15 000 znaků.
- **Optimalizace:** Převést HTML v Cheerio na čistý strukturovaný text/Markdown (zachovat pouze `h1–h4`, `p`, `ul/li`, tabulky, datumy a názvy Pokémonů; odstranit veškeré atributy, styly, cookie lišty a patičky).
- **Přínos:** Snížení vstupních tokenů o **50–70 %**, méně šumu a vyšší přesnost JSON extrakce.

### 3. Hybridní směrování modelů (Model Routing) + kontrola `thinkingBudget`
- **`gemini-2.5-flash` (`thinkingBudget: 512–1024`)**: Složité oficiální články (`Monthly Content Update`, `GO Fest`, `GO Tour`, sezónní články s mnoha daty, habitaty a novými mechanikami).
- **`gemini-2.5-flash` (`thinkingBudget: 0`)**: Standardní eventové články (`Community Day`, `Spotlight Hour`) a jednorázový Pokédex batch — eliminuje náklady na thinking tokeny, které stojí $2,50 / 1M.
- **`gemini-2.5-flash-lite` (`thinkingBudget: 0`)**: Krátké překlady Field Research úkolů, doplnění 4jazyčných popisků raid bossů / Rocket lídrů, normalizace komunitních hlášení.
- **Vždy používat `responseMimeType: "application/json"` + `responseSchema`**: Zaručuje validní JSON bez zbytečného „okecávání“ (šetří výstupní tokeny i retries).

### 4. Rozpočtové pojistky v Google Cloud Billing & API Quotas
Aby nemohla chyba v cronu nebo nekonečná smyčka vyčerpat kreditní kartu, nastavte před spuštěním produkce 3 ochranné vrstvy:
1. **Google Cloud Billing Budget & Alerts:** Vytvořit měsíční rozpočet **$5,00 (~118 Kč)** s e-mailovým upozorněním při **50 % ($2,50)**, **80 % ($4,00)** a **100 % ($5,00)**.
2. **Aplikační denní/měsíční strop v backendu:** Jednoduchý čítač v `dataStore` (např. `MAX_DAILY_AI_CALLS = 15`, `MAX_MONTHLY_AI_CALLS = 150` pro cron, s možností ručního přepsání adminem).
3. **API Rate Limit v Google Cloud Console (`Generative Language API`):** Nastavit vlastní pevný limit Requests Per Day (RPD), např. **200 RPD** pro produkční klíč (pro jednorázovou Pokédex migraci použít separátní dočasný skript/klíč přes Batch API).

---

## 7. Shrnutí doporučeného rozpočtu

| Položka | Doporučený model & režim | Odhadovaná cena (USD) | Odhadovaná cena (CZK @ 23,50) |
|---|---|---:|---:|
| **Jednorázová migrace Pokédexu & PoGoDle** *(1 210 záznamů, 4 jazyky, +10 % rezerva)* | `gemini-2.5-flash` (**Batch API -50 %**) | **$1,07 – $1,57** | **~25 – 37 Kč** |
| **Běžný měsíční provoz** *(News ingest + Raid/Research/Rocket enrichment)* | **Hybrid** (`2.5 Flash` + `2.5 Flash-Lite`) | **$0,28 – $0,36 / měs.** | **~6,50 – 8,55 Kč / měs.** |
| **Špičkový měsíc (2× provoz — GO Fest / Tour)** | **Hybrid** (`2.5 Flash` + `2.5 Flash-Lite`) | **$0,71 – $0,94 / měs.** | **~17 – 22 Kč / měs.** |
| **Celý 1. rok provozu (včetně migrace Pokédexu)** | Paid Tier (komerční licence, data netrénují modely) | **~$5,00 – $6,20 / 1. rok** | **~118 – 146 Kč / 1. rok** |
