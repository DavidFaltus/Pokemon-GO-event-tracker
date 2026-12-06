# Audit všech datových a mediálních zdrojů & Plán monetizovatelné architektury

Tento dokument shrnuje kompletní audit všech externích zdrojů dat, API a médií nalezených napříč backendem i frontendem aplikace **PoGo Events Tracker** (`pogoevents.app`), hodnotí jejich soulad s licencemi, podmínkami použití (ToS) a pravidly **Google AdSense**, a navrhuje konkrétní cílovou architekturu pro plně legální monetizaci při zachování (a vylepšení) 100 % funkcionality webu.

---

## 1. Důležité rozlišení dvou právních vrstev

Při monetizaci fanouškovského portálu pro Pokémon GO je nutné odlišit dvě samostatné roviny:

1. **Vrstva A — Podmínky a autorská práva třetích stran + pravidla Google AdSense:**
   - Zákazy reklam v komunitních API (`ScrapedDuck`), zákaz scrapování konkurenčních webů (`LeekDuck`, `Pokémon GO Hub`), proprietární repozitáře (`pokemon-go-api`), nepovolený hotlinking cizích serverů (`pokemondb.net`, `static.wikia.nocookie.net`, `local.pokemon.jp`, `cdn.leekduck.com`), chybějící MIT/BSD atribuce (`PvPoke`, `PokéAPI`) a pravidlo Google AdSense proti **Scraped Content**.
   - **Tuto vrstvu lze vyřešit na 100 % čistě** pomocí níže navrženého plánu.
2. **Vrstva B — Duševní vlastnictví The Pokémon Company / Nintendo / Scopely (Niantic):**
   - **Herní fakta, data eventů, číselné statistiky, vlastní výpočty (DPS/TDO/ER, 100% IV CP), vlastní originální články a nástroje** nejsou chráněny autorským právem jako fakta/matematika — přesně na tomto redakčním modelu fungují všechny velké monetizované portály s reklamami (Pokémon GO Hub, LeekDuck, PvPoke, Pokebattler, Serebii, Bulbapedia).
   - **Oficiální ilustrace/sprity a doslovné herní texty** jsou vždy duševním vlastnictvím The Pokémon Company / Nintendo / Scopely (i když jsou zabaleny v CC0 repozitáři jako `PokeAPI/sprites`). Lze je používat pouze v nezbytném informačním/redakčním rozsahu pod *Fair Use* / zpravodajskou licencí s jasným disclaimerem — **nikoli** masivním hotlinkováním z `local.pokemon.jp` nebo doslovným kopírováním oficiálních článků.

---

## 2. Kompletní audit všech 18 nalezených externích zdrojů

### 🔴 Skupina A — Zásadní rozpory s pravidly nebo zákaz monetizace (NUTNÉ NAHRADIT / ODSTRANIT)

| # | Zdroj | Kde se používá v kódu | Licence / Pravidla zdroje | Zjištěný rozpor |
|---|---|---|---|---|
| 1 | **`bigfoott/ScrapedDuck`** (`cdn/fastly/gcore.jsdelivr.net` + `raw.githubusercontent.com`) | [scrapedDuckIngest.ts](backend/src/ingest/scrapedDuckIngest.ts), [config.ts](frontend/src/config.ts#L12-L93), [sitemapGenerator.ts](frontend/src/utils/sitemapGenerator.ts#L226-L228) | AGPL-3.0 kód + README *For Developers*: **zákaz reklam**, zákaz paywallu, povinný kredit ScrapedDuck + LeekDuck, min. 5min interval | ❌ **Zákaz reklamní monetizace** vs. AdSense.<br>❌ Chybí viditelný kredit ve `Footer.tsx` a `legalData.ts`.<br>❌ **[config.ts](frontend/src/config.ts#L86)** při výpadku backendu volá ScrapedDuck **přímo z prohlížečů uživatelů s 1minutovým cache-busterem** (porušuje 5min limit!).<br>⚠️ Veřejné `?nocache=true` v [index.ts](backend/src/index.ts#L847-L997) umožňuje obejít cache. |
| 2 | **`leekduck.com` & `cdn.leekduck.com`** | Přímý HTML scraping: [scraper.ts](backend/src/scraper.ts#L1989-L2019), [L2530](backend/src/scraper.ts#L2530), [L2919](backend/src/scraper.ts#L2919). Hotlinky (110 ref.): [dittoEggs.ts](frontend/src/data/dittoEggs.ts), [specialEvents.ts](frontend/src/data/specialEvents.ts), [App.tsx](frontend/src/App.tsx) | Komerční web s reklamami, *All rights reserved* | ❌ Neoprávněné přímé scrapování HTML konkurenčního webu (včetně rotace browser UA v `scraper.ts` kvůli `HTTP 429`).<br>❌ Vysoké riziko zamítnutí **Google AdSense** (*Scraped Content*).<br>❌ Hotlinking cizího CDN v datech. |
| 3 | **`pokemongohub.net`** | [scraper.ts](backend/src/scraper.ts#L2179-L2225) (`/wp-json/wp/v2/posts`, `/?s=`, články) a [L2428](backend/src/scraper.ts#L2428) (`/post/guide/current-go-raids/`) | Komerční konkurenční portál, autorská práva k článkům a databázi | ❌ Automatizované stahování článků a raid seznamů komerčního konkurenta bez souhlasu a atribuce.<br>❌ Porušení **Google AdSense** pravidla proti scrapovanému obsahu. |
| 4 | **`local.pokemon.jp`** (Pokémon Local Acts / Poké Lids) | **1 008 přímých hotlinků** v [pokelidDetailsData.ts](frontend/src/data/pokelidDetailsData.ts), [guidesData.ts](frontend/src/data/guidesData.ts), [defaultGuidesData.ts](backend/src/data/defaultGuidesData.ts) | Oficiální web The Pokémon Company — výhradně osobní nekomerční užití, zákaz komerčního využití a hotlinkování | ❌ Masivní přímý hotlinking (1 008 obrázků) přímo ze serverů The Pokémon Company na monetizovaném webu. |
| 5 | **`static.wikia.nocookie.net`** (Fandom Pokémon GO Wiki) | **104 přímých hotlinků** (Location Cards / Special Backgrounds) v [defaultGuidesData.ts](backend/src/data/defaultGuidesData.ts) a [guidesData.ts](frontend/src/data/guidesData.ts) | CC-BY-SA 3.0 platí **pouze pro text**, ne pro obrázky; Fandom blokuje/zakazuje externí hotlinking svého CDN | ❌ Hotlinkování Fandom CDN na komerčním webu bez licence k obrázkům (navíc technické riziko rozbití obrázků při blokaci refereru). |
| 6 | **`img.pokemondb.net`** (Pokémon Database) | [assetResolver.ts](backend/src/assets/assetResolver.ts#L33-L62), [scraper.ts](backend/src/scraper.ts#L1369), [index.ts](backend/src/index.ts#L737), [PokedexDetailView.tsx](frontend/src/components/PokedexDetailView.tsx#L178), [FriendFinderView.tsx](frontend/src/components/FriendFinderView.tsx#L67), [PokedleSilhouetteCanvas.tsx](frontend/src/components/PokedleSilhouetteCanvas.tsx#L39), [MonthSummaryInfographic.tsx](frontend/src/components/MonthSummaryInfographic.tsx#L70) | Hotlinking spritů je povolen **pouze s jejich zpětným odkazem** na `pokemondb.net`, jinak nutno hostovat vlastní kopii | ❌ Hromadné hotlinkování `img.pokemondb.net` bez povinného zpětného odkazu → porušení podmínek provozovatele a riziko zablokování domény. |
| 7 | **`pokemon-go-api/pokemon-go-api`** & **`pokemon-go-api/assets`** | [generateRankings.ts](backend/src/scripts/generateRankings.ts#L22), [PokedexView.tsx](frontend/src/components/PokedexView.tsx#L267), [PokedexDetailView.tsx](frontend/src/components/PokedexDetailView.tsx#L188) | V `composer.json` je explicitně uvedeno **`"license": "proprietary"`**; žádný open-source `LICENSE` soubor | ❌ Nemáte oprávnění (licenci) přebírat jejich JSON API ani assety do komerční aplikace bez svolení autora. |

---

### 🟡 Skupina B — Šedá zóna, chybějící licence nebo chybějící povinná atribuce (SNADNO OPRAVITELNÉ / K ÚPRAVĚ)

| # | Zdroj | Kde se používá | Licence / Pravidla | Stav a co upravit |
|---|---|---|---|---|
| 8 | **`PvPoke/pvpoke`** (`gamemaster.json` + `rankings-*.json`) | [pvpokeGamemasterService.ts](backend/src/services/pvpokeGamemasterService.ts), [pvpokeRankingsService.ts](backend/src/services/pvpokeRankingsService.ts), [generateUnifiedMeta.ts](backend/src/scripts/generateUnifiedMeta.ts) | **MIT License** — komerční použití **POVOLENO** za podmínky zachování copyright + MIT notice | ✅ Stahujete z GitHubu (ne scrapováním `pvpoke.com`) se SHA checkem 1× denně — příkladné.<br>⚠️ **Chybí povinný copyright notice**: doplnit do `/about`, `/disclaimer` a `THIRD_PARTY_LICENSES.md` text `Copyright (c) 2019 PvPoke (MIT License)` + odkaz na `pvpoke.com`. |
| 9 | **`PokeAPI/pokeapi`** (CSV data) & **`PokeAPI/sprites`** | [generatePokedleData.ts](backend/src/scripts/generatePokedleData.ts#L22-L31), [generatePokedexDescriptions.ts](backend/src/scripts/generatePokedexDescriptions.ts#L76-L82), 240+ odkazů na `raw.githubusercontent.com/PokeAPI/sprites` | `pokeapi`: **BSD-3-Clause** (komerční užití povoleno s notice). `sprites`: CC0 wrapper, ale *„All image contents within are Copyright The Pokémon Company“* | ✅ CSV data stahujete jen při buildu s lokální cache.<br>⚠️ Doplnit plnou **BSD-3-Clause** doložku (`Paul Hallett and PokéAPI contributors`).<br>⚠️ Nepoužívat `raw.githubusercontent.com` jako produkční image CDN → optimalizovat a hostovat vlastní WebP na vlastním CDN/Storage. |
| 10 | **`PokeMiners/pogo_assets`** & **`ZeChrales/PogoAssets`** | [generatePokedexDescriptions.ts](backend/src/scripts/generatePokedexDescriptions.ts#L63-L74), [generatePokedexCatalog.ts](backend/src/scripts/generatePokedexCatalog.ts#L766), [imageResolver.ts](frontend/src/utils/imageResolver.ts) | **Bez `LICENSE` souboru** (= právně *All Rights Reserved* pro repo) + dataminované APK assety Nianticu/TPC. `ZeChrales` je navíc mrtvé od roku 2020 | ⚠️ Odstranit `ZeChrales/PogoAssets`. U Pokédex popisů nahradit doslovné texty z APK vlastními originálními redakčními popisy (obrovské zlepšení i pro SEO / Google AdSense místo duplicitního textu). |
| 11 | **`duiker101/pokemon-type-svg-icons`** | [EventCard.tsx](frontend/src/components/EventCard.tsx#L260), [PokedleView.tsx](frontend/src/components/PokedleView.tsx#L1508), [PokemonRankingsView.tsx](frontend/src/components/PokemonRankingsView.tsx#L74), [RaidInfographic.tsx](frontend/src/components/RaidInfographic.tsx#L58), [typeBadgeHelper.tsx](frontend/src/utils/typeBadgeHelper.tsx#L148) | Bez formálního `LICENSE` souboru (README uvádí jen *„for any use“*, původní design z Dribbble) | ⚠️ Zbytečná externí závislost na `raw.githubusercontent.com` — snadno nahraditelné 18 vlastními originálními inline SVG ikonami. |
| 12 | **`pokemongo.com` / `pokemongolive.com`** | [scraper.ts](backend/src/scraper.ts#L2088-L2105) (`/en/news/`) | Oficiální oznámení Scopely Explore / Niantic (ToS zakazuje agresivní scraping a kopírování textů/grafiky, ale fakta nejsou autorsky chráněna) | ⚠️ **Nepřepisovat doslovně texty ani nehotlinkovat jejich obrázky**. Používat výhradně šetrný poller (1× za 4–6 h s `ETag`/`If-Modified-Since`) pro zjištění nových oficiálních zpráv → extrakce čistých **faktů** (termíny, Pokémoni, bonusy) → vlastní redakční texty v CS/EN/JA/RU + odkaz na oficiální zdroj. |
| 13 | **`api.allorigins.win`** (veřejný CORS proxy) | [EventCard.tsx](frontend/src/components/EventCard.tsx#L589) | MIT open-source kód, ale veřejná instance bez SLA — není pro produkční komerční traffic | ⚠️ Nyní každý uživatel v prohlížeči přes proxy stahuje stránky `pokemongolive.com` pro kontrolu 404! Úplně odstranit z frontendu; validaci URL dělat 1× na backendu. |
| 14 | **Vlastní JSON-LD `CC BY-NC 4.0`** | [raids/page.tsx](frontend/src/app/[lang]/raids/page.tsx#L83), [rankings/page.tsx](frontend/src/app/[lang]/rankings/page.tsx#L69), [rocket/page.tsx](frontend/src/app/[lang]/rocket/page.tsx#L81) | Deklarujete vlastní `Dataset` pod nekomerční licencí `BY-NC 4.0` | ⚠️ Sjednotit na `https://pogoevents.app/{lang}/terms` (nebo `CC BY 4.0` pro vlastní agregovaná data), aby metadata nebyla matoucí vůči reklamní monetizaci. |

---

### 🟢 Skupina C — V souladu s komerční monetizací

| # | Zdroj | Kde se používá | Stav |
|---|---|---|---|
| 15 | **`images.unsplash.com`** (6 fotek) | [AdminPanelView.tsx](frontend/src/components/AdminPanelView.tsx#L481-L486), [imageResolver.ts](frontend/src/utils/imageResolver.ts#L741-L838) | ✅ **Unsplash License** povoluje komerční použití bez povinnosti atribuce (doporučeno stáhnout do `frontend/public/` nebo nahradit vlastními bannery). |
| 16 | **`api.qrserver.com` (goQR.me)** | [FriendFinderView.tsx](frontend/src/components/FriendFinderView.tsx#L1010) | ✅ Komerční využití výslovně povoleno zdarma (ještě lepší je lokální JS balíček `qrcode` — funguje offline a neposílá kódy třetí straně). |
| 17 | **`timeapi.io`** | [NotificationSettings.tsx](frontend/src/components/NotificationSettings.tsx#L135) | ✅ Zdarma i komerčně, bez SLA (lze nahradit 100% lokálním `Intl.DateTimeFormat` + `tz-lookup` bez externího API). |
| 18 | **Google APIs (`Gemini`, `Cloud Vision`, `Fonts`, `Maps`) & odchozí odkazy (`Pokebattler`)** | [aiFallbackIngest.ts](backend/src/ai/aiFallbackIngest.ts), [contestOcrService.ts](backend/src/services/contestOcrService.ts), [RaidDifficultyBox.tsx](frontend/src/components/RaidDifficultyBox.tsx) | ✅ Oficiální komerčně použitelné služby / běžné odchozí odkazy. U Gemini pro produkci použít placený billing tier (standardní komerční podmínky a vyšší kvóty). |

> [!WARNING]
> **Další zjištění k Google AdSense:** V [layout.tsx](frontend/src/app/layout.tsx#L79-L85) se nyní `adsbygoogle.js` načítá **globálně na každé stránce** (včetně tenkých utility/game obrazovek `/filter`, `/pokedle`, `/friends`, `/admin`), přestože v projektu už existuje route-aware komponenta [AdSenseScript.tsx](frontend/src/components/AdSenseScript.tsx) s redakčním whitelistem, která není vůbec připojená! Přepnutí na `AdSenseScript` výrazně pomůže schválení i dlouhodobé kvalitě AdSense účtu.

---

## 3. Cílová architektura: 100 % čistá, nezávislá a monetizovatelná pipeline

Cílem je **zcela eliminovat závislost na ScrapedDuck, LeekDuck, Pokémon GO Hub, `pokemon-go-api`, Fandomu, PokémonDB a `local.pokemon.jp`**, přitom **zachovat každou existující sekci webu** a posunout aplikaci na úroveň nezávislého redakčního a analytického portálu.

```mermaid
flowchart TD
    subgraph Sources["Čisté a povolené zdroje"]
        S1["Oficiální Pokémon GO News<br/>(pokemongo.com/en/news)"]
        S2["PvPoke GitHub (MIT)<br/>gamemaster.json + rankings-*.json"]
        S3["PokéAPI GitHub (BSD-3-Clause)<br/>species, colors, evolution CSV"]
        S4["Vlastní PvE Moves Registry<br/>(backend/data/pveMovesRegistry.json)"]
        S5["Admin Panel + Komunitní hlášení<br/>(Crowdsourced Rotation Reports)"]
    end

    subgraph Pipeline["Vlastní Backend Ingest & Výpočetní Engine (Cloud Run)"]
        P1["Official News Poller (ETag, 4–6h)<br/>+ Gemini AI Structured Extractor"]
        P2["Own Math & Meta Engine<br/>(DPS/TDO/ER, 100% IV CP, Raid Counters)"]
        P3["Rotation Manager<br/>(Events, Raids, Eggs, Research, Rocket)"]
        P4["GCS + Persistent JSON Store<br/>+ Static CDN Snapshots"]
    end

    subgraph Delivery["Vlastní CDN & Frontend (Next.js SSG + Firebase Hosting)"]
        D1["Vlastní Self-Hosted Média<br/>(SVG Type/Item ikony, vlastní bannery, WebP)"]
        D2["Public API + SSG Pages<br/>(4 jazyky: CS, EN, JA, RU)"]
        D3["Route-Aware AdSense<br/>(pouze redakční a hodnotné stránky)"]
    end

    S1 --> P1 --> P3
    S2 --> P2
    S3 --> P2
    S4 --> P2
    S5 --> P3
    P2 --> P3 --> P4
    P4 --> D2
    D1 --> D2 --> D3
```

---

## 4. Konkrétní řešení pro každou část funkcionality (co nahradí co)

### A. Události (`Events` + `Event Details`) & Měsíční kalendář (5★/Mega/Max Battles/Spotlight/Raid Hours)
- **Jak dnes:** ScrapedDuck `events.min.json` + HTML scraping `leekduck.com` a `pokemongohub.net`.
- **Nové řešení (čisté + lepší než dnes):**
  1. **Official News Poller (`backend/src/ingest/officialNewsIngest.ts`):** Každých 4–6 hodin zkontroluje seznam odkazů `/news/...` na `pokemongo.com/en/news` (šetrně s `ETag`/`If-Modified-Since` a vlastním UA; živý test potvrdil, že stránky vrací čisté HTML s plnými detaily jako `monthly-content-update-*`, `community-day-*`, `go-pass-*`, `gigantamax-*`, apod.).
  2. **AI Structured Fact Extractor (Gemini 2.5 Flash s JSON Schema):** Z nově nalezeného oficiálního článku extrahuje **výhradně faktická data** (přesné `start`/`end` časy, názvy debutů, divoké spawny, bonusy, raid bossy, eventová vajíčka, featured/legacy útoky, GO Pass / Max Battles) a vygeneruje **100% originální redakční shrnutí a taktické doporučení v CS/EN/JA/RU**.
  3. **Admin Draft & 1-Click Publish:** Nové eventy se uloží v `dataStore` (GCS + lokální cache) a v **Admin panelu** (který už máte vybudovaný!) dostanete přehled s možností okamžité úpravy či potvrzení (nebo automatické publikace při vysoké confidence skóre).
  4. **Zlepšení oproti ScrapedDucku:**
     - Okamžitá podpora **Max Battles / Dynamax / Gigantamax** a **GO Pass**, kde ScrapedDuck často pokulhává.
     - Každý event má od začátku **pravou oficiální URL** na `pokemongo.com/news/...` → kompletní zrušení rozbitého a pomalého `api.allorigins.win` z `EventCard.tsx`.
     - **Originální autorské texty** v 4 jazycích → výrazně lepší SEO i bezproblémové schválení AdSense.

### B. Živé rotace: Raidy, Team GO Rocket, Vajíčka, Field Research
Tyto 4 sekce se liší frekvencí změn a z velké části lze jejich údržbu **zautomatizovat a zbytek zvládnout za pár minut měsíčně**:

| Sekce | Jak často se reálně mění | Nový zdroj dat (0 % závislosti na LeekDuck / ScrapedDuck) |
|---|---|---|
| **5★, Mega, Shadow 5★ & Max Battles** | 1× týdně / při eventu | **Automaticky z oficiálního `Monthly Content Update`** a eventových článků (Stream A) — všechny tyto bossy Niantic/Scopely předem oznamuje! |
| **1★ a 3★ Raidy** | Při výměně hlavních raidů (~1–2× týdně) | **Rychlý Admin Raid Picker** (vyberete 6–10 Pokémonů podle jména, CP / 100% IV / Weather Boost / Countery / Difficulty se dopočítají **100 % automaticky** z našeho enginu!) + **komunitní tlačítko „Nahlásit změnu raidu“** od hráčů. |
| **Team GO Rocket (Giovanni, Lídři, Grunti)** | Jen **~4× ročně** (při Rocket Takeover!) | **Admin Rocket Editor** (aktualizace 4× ročně zabere ~5–10 min; countery, typy a meta hodnocení se generují automaticky) + **komunitní hlášení** od hráčů se schválením v Adminu. |
| **Egg Pools (2/5/7/10/12 km, Adventure Sync, Route/1 km)** | Sezónní základ **4× ročně** + eventové 7 km | Eventová vajíčka se extrahují **automaticky z oficiálních event článků** (Stream A). Základní sezónní pool se upraví 1× za 3 měsíce v Admin panelu (+ komunitní hlášení rarity tierů). Min/Max CP se počítá **100 % automaticky** pro Lv 20! |
| **Field Research** | Sezónní sada **1× za 1–3 měsíce** + eventové úkoly | Eventové úkoly se extrahují z oficiálních oznámení + **komunitní formulář „Přidat/ověřit Field Research“** (hráči z webu pošlou úkol a odměnu, admin jedním kliknutím schválí) + náš engine automaticky dopočítá Lv 15 Min/Max CP a 100% IV! |

> [!TIP]
> **Přidaná hodnota komunitního hlášení (Crowdsourcing):** Stejně jako už máte fungující `Friend Finder` a `Contest Hub`, přidání jednoduchého modálu **„Nahlásit změnu rotace“** (s volitelným uznáním přezdívky trenéra a rate-limitem) z vás udělá **vlastní nezávislý primární zdroj** bez nutnosti cokoliv od kohokoliv opisovat — a zároveň zlepší věrnost uživatelů.

### C. Pokédex, PvE Rankings, PvP Rankings & PoGoDle
- **Odstranit `pokemon-go-api/pokemon-go-api`** (`license: proprietary`).
- **Nová čistá kombinace pro build pipeline:**
  1. **`PvPoke/pvpoke` (MIT License):** Poskytuje **1 753 Pokémonů & forem** (vč. Shadow/Mega/Regional/Fusion), jejich přesné **Pokémon GO Base Stats** (`atk`, `def`, `hp`), seznam rychlých/nabitých útoků, evoluční rodiny, buddy distance, third move cost a **všechny 4 PvP žebříčky** (`Great`, `Ultra`, `Master`, `Little`).
  2. **`PokeAPI/pokeapi` (BSD-3-Clause):** Poskytuje taxonomii, generace, barvy pro PoGoDle (`pokemon_colors.csv`), evoluční stupně (`pokemon_species.csv`) a oficiální lokalizované názvy druhů (`pokemon_species_names.csv` — včetně japonštiny a ruštiny, takže **nepotřebujete ani `PokeMiners/pogo_assets` pro ruské názvy!**).
  3. **Vlastní `backend/data/pveMovesRegistry.json`:** Protože `PvPoke` obsahuje PvP parametry útoků, uložíte si do vlastního repa malý strukturovaný JSON s ~350 faktickými číselnými parametry PvE útoků (`power`, `energy`, `durationMs` — číselná herní fakta nejsou autorsky chráněna) a při každé sezónní aktualizaci útoků (4× ročně) je jedním skriptem aktualizujete ze sezónních patch notes.
  4. **Pokédex & PoGoDle popisy:** Místo kopírování dataminovaného `PokeMiners/pogo_assets` vygenerovat (jednorázovým build skriptem s redakční kontrolou) **vlastní originální, taktické a herní popisy** ve všech 4 jazycích — pro Google SEO a AdSense je to obrovský posun od duplicitního obsahu k unikátnímu redakčnímu obsahu!

### D. Média, ikony a obrázky (0 % cizího hotlinkingu)
1. **Typové ikony (18 ks):** Vytvořit vlastní inline SVG komponentu `TypeIcon.tsx` → smazat všechny odkazy na `duiker101/pokemon-type-svg-icons`.
2. **Eventové bannery (6 ks):** Vygenerovat vlastní tematické dark-glassmorphic bannery do `frontend/public/images/banners/` → smazat `images.unsplash.com`.
3. **Item ikony (Poké Ball, Incubator, Raid Pass, Rare Candy, …):** Vlastní jednotná sada minimalistických SVG ikon v `frontend/public/images/items/` → smazat všechny odkazy na `cdn.leekduck.com` (a aktualizovat pravidlo v [AGENTS.md](AGENTS.md#L186-L188)).
4. **Poké Lids (`local.pokemon.jp` — 1 008 hotlinků):** Odstranit hotlinkování obrázků z `local.pokemon.jp`. Karta každého Poké Lidu zobrazí název města, prefekturu, GPS odkaz na Google Maps, profil vyobrazených Pokémonů, sběratelský checklist a přímé tlačítko **„Otevřít oficiální náhled na local.pokemon.jp“**.
5. **Location Cards & Special Backgrounds (`static.wikia.nocookie.net` — 104 hotlinků):** Nahradit vlastními interaktivními CSS/SVG sběratelskými kartami (město, rok, popis motivu, seznam Pokémonů, vizuální efekt) nebo vlastními screenshoty z vlastního hraní.
6. **Pokémon sprity & artworky (`img.pokemondb.net`, `ZeChrales/PogoAssets`, `pokemon-go-api/assets`, `raw.githubusercontent.com/PokeAPI/sprites`):**
   - Úplně zrušit hotlinking `img.pokemondb.net`, `ZeChrales` a `pokemon-go-api/assets`.
   - Jednotný vlastní asset pipeline: buď self-hosted optimalizované WebP v GCS/Firebase Storage CDN (např. z `PokeAPI/sprites` CC0 repozitáře zmenšené na 256px WebP — extrémně rychlé LCP, 0 cizího bandwidthu), s jasným *Fair Use* disclaimerem.

### E. Odolnost, bezpečnost a právní čistota
1. **Odstranit frontend fallback na ScrapedDuck** v [config.ts](frontend/src/config.ts#L12-L93) a nahradit ho vlastními statickými JSON zálohami na vlastním hostingu (`/fallback/events.json`, `/fallback/raids.json`, …) aktualizovanými při buildu / z GCS.
2. **Odstranit `api.allorigins.win`** z [EventCard.tsx](frontend/src/components/EventCard.tsx#L589).
3. **Nahradit `api.qrserver.com` a `timeapi.io`** lokálními JS řešeními (`qrcode` + `Intl.DateTimeFormat`/`tz-lookup`) → rychlejší, 100 % offline, lepší GDPR soukromí.
4. **Zabezpečit `?nocache=true`** v [index.ts](backend/src/index.ts#L847-L997) pouze pro autentizovaného admina (`requireAuth`).
5. **Přidat řádné licence & atribuce** do [Footer.tsx](frontend/src/components/Footer.tsx), [legalData.ts](frontend/src/data/legalData.ts) (`/about`, `/disclaimer`) a `THIRD_PARTY_LICENSES.md`:
   - `PvPoke` (Copyright © 2019 PvPoke, MIT License)
   - `PokéAPI` (Copyright © 2013–2023 Paul Hallett and PokéAPI contributors, BSD-3-Clause)
   - Jasná aktualizace JSON-LD `license` na `/raids`, `/rankings`, `/rocket`.
6. **Aktivovat route-aware [AdSenseScript.tsx](frontend/src/components/AdSenseScript.tsx)** místo globálního načítání AdSense v [layout.tsx](frontend/src/app/layout.tsx#L79-L85), aby se reklamy načítaly jen na obsahově bohatých redakčních stránkách.

---

## 5. Doporučený fázovaný plán realizace

| Fáze | Rozsah prací | Dopad |
|---|---|---|
| **Fáze 1: Okamžité odstranění největších rizik (1–2 dny)** | 1. Odstranit globální AdSense z `layout.tsx` a napojit `AdSenseScript.tsx` (nebo AdSense pozastavit do dokončení Fáze 2–3).<br>2. Odstranit `pokemongohub.net` a `leekduck.com` HTML scraping ze `scraper.ts`.<br>3. Zrušit `api.allorigins.win`, zamknout `?nocache=true` pro admina, zrušit přímý ScrapedDuck fallback z `frontend/src/config.ts`.<br>4. Doplnit MIT/BSD licenční doložky (`PvPoke`, `PokéAPI`) a opravit JSON-LD `by-nc/4.0`. | Okamžitá eliminace porušování ToS třetích stran, rate-limit děr a nejhorších AdSense *Scraped Content* signálů. |
| **Fáze 2: Vlastní datová pipeline pro Eventy & Rotace (3–5 dnů)** | 1. Postavit `officialNewsIngest.ts` (`pokemongo.com/en/news` + Gemini 2.5 Flash strukturovaný extraktor + 4jazyčné redakční shrnutí).<br>2. Rozšířit stávající **Admin Panel** o rychlé editory pro Raids, Rocket Lineups, Egg Pools a Field Research (s automatickým výpočtem CP, 100% IV a counterů).<br>3. Přidat vlastní JSON fallback snapshoty na Firebase Hosting/GCS.<br>4. Odstranit `scrapedDuckIngest.ts` a přepnout backend na 100 % vlastní data. | **Plná nezávislost na ScrapedDuck a LeekDuck** — odstranění hlavní překážky pro monetizaci přes Google AdSense. |
| **Fáze 3: Čistý Pokédex & Rankings engine (2–3 dny)** | 1. Přepsat `generateRankings.ts` a `generatePokedexCatalog.ts` tak, aby četly z `PvPoke` (MIT) + `PokéAPI` (BSD-3-Clause) + vlastního `pveMovesRegistry.json` (odstranit proprietární `pokemon-go-api` a `PokeMiners`).<br>2. Vygenerovat originální 4jazyčné redakční popisy pro Pokédex a PoGoDle. | 100 % licenčně čistý Pokédex + masivní zlepšení unikátnosti obsahu pro Google SEO a AdSense. |
| **Fáze 4: Konec hotlinkování médií & lokální utility (2–3 dny)** | 1. Nahradit 1 008 hotlinků `local.pokemon.jp` interaktivní kartou + odkazem na oficiální web.<br>2. Nahradit 104 hotlinků `static.wikia.nocookie.net` vlastními CSS/SVG kartami.<br>3. Vytvořit vlastní SVG typové a item ikony (smazat `duiker101` a `cdn.leekduck.com`).<br>4. Nahradit `img.pokemondb.net` a `ZeChrales` vlastním self-hosted WebP asset CDN.<br>5. Nahradit `api.qrserver.com` a `timeapi.io` lokálními knihovnami. | 0 % cizího hotlinkingu, rychlejší načítání (LCP), fungování offline, 100 % ochrana proti výpadkům či blokacím třetích stran. |
| **Fáze 5: Komunitní Crowdsourcing Hub (volitelné vylepšení, 2 dny)** | Přidat tlačítko *„Nahlásit změnu rotace“* (Raids / Rocket / Research / Eggs) napojené na schvalovací frontu v Admin panelu. | Automatické udržování čerstvosti živých rotací pomocí komunity + vyšší engagement webu. |
