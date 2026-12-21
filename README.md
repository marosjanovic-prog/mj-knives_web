# Nože Janovič / Janovic knives — Osobný web hobby nožiara (Maroš Janovič)

Statický dvojjazyčný web (**SK / EN** — *Nože Janovič* / *Janovic knives*) pre hobby nožiara **Maroša Janoviča** (značka *mj*), publikovaný na vlastnej doméne **[`https://janovicknives.com/`](https://janovicknives.com/)** cez **GitHub Pages**. Web zámerne neobsahuje e-shop ani platobnú bránu — slúži ako portfólio vyrobených nožov a prezentácia aktuálne dostupných kusov.

> **Hľadáš rýchly manuál na každodennú správu nožov, publikovanie a doménu?** Pozri stručný prevádzkový návod v **[`SPRAVA-WEBU.md`](SPRAVA-WEBU.md)**. Tento súbor (`README.md`) slúži ako kompletná technická a vývojová dokumentácia projektu.

---

## 1. Cieľ a rozsah projektu

* **Hosting a doména:** Statický web na **GitHub Pages** s vlastnou doménou a HTTPS na **[`https://janovicknives.com/`](https://janovicknives.com/)** (DNS cez Websupport, repozitár [`marosjanovic-prog/mj-knives_web`](https://github.com/marosjanovic-prog/mj-knives_web)).
* **Jazykové mutácie:** Slovenčina (`sk`) a angličtina (`en`) s automatickou detekciou podľa krajiny (SK/CZ → `sk`, ostatné krajiny → `en`; časová zóna + jazyk/región prehliadača + overenie IP cez `api.country.is` so záložným `get.geojs.io`) a prepínačom v hlavičke (manuálna voľba uložená v `localStorage`, možnosť prebiť aj cez `?lang=sk` / `?lang=en`).
* **Sekcie webu (horné menu: *O mne* — *Aktuálne nože* — *Vyrobené nože* — *Kontakt*):**
  1. **O mne** (*About*) — príbeh, dielňa, remeselný prístup, okrúhly portrétny medailón autora (`assets/maros-janovic.webp`) a detail čepele so značkou `mj`.
  2. **Aktuálne nože** (*Available Knives*) — nože z `data/noze.json` so stavom `"status": "available"`, zobrazením ceny (`price_eur`, ktorá sa automaticky skryje po prepnutí do `"sold"`) a tlačidlom pre nezáväzný dopyt (*„Mám záujem“* → modálny kontaktný formulár s predvyplneným nožom odosielaný cez Web3Forms na e-mail autora, s priamym `mailto:` fallbackom).
  3. **Vyrobené nože** (*Gallery / Made Knives*) — zobrazuje výlučne predané nože (`"status": "sold"`, bez duplicity s aktuálne voľnými nožmi): na úvodnej stránke prehľad **9 najnovších predaných nožov** (mriežka 3×3 na desktope) a preklik (aj z horného menu a úvodného tlačidla *„Pozrieť archív“*) priamo v tom istom okne na samostatnú galériu **`galeria.html`** s kompletným archívom predaných nožov, filtrovaním ukladaným do URL (kategória, oceľ, vyhľadávanie, zoradenie) a lazy-loadingom náhľadov. Detail každého noža sa otvára v tom istom okne na samostatnej responzívnej stránke **`noz.html?id=<id>`** s galériou fotiek, celoobrazovkovým lightboxom a prirodzeným fungovaním tlačidla Späť.
  4. **Kontakt** (*Contact*) — priamy e-mail (`maros.janovic@gmail.com` + dopytový formulár a tlačidlo na kopírovanie), Facebook (`facebook.com/nozejanovic`) a Instagram (`@janovic.knives`). Web zámerne neobsahuje žiadne odkazy na `knife.cz`.

---

## 2. Aktuálny stav projektu

* [x] **Fáza 1 — Import archívu z `knife.cz` (jednorazová aktivita):** Hotové. Stiahnutých všetkých 14 strán vlákna [knife.cz (t=32582)](https://www.knife.cz/Default.aspx?tabid=53&g=posts&t=32582) autora `maros.janovic` (`u=10511`) bez jedinej chyby (115 príspevkov s fotkami, 758 originálnych fotiek → WebP). Po dokončení migrácie a spustení produkčnej domény boli dočasné pracovné súbory z importu (`scripts/scrape_knife_cz.py`, `images/posts/`, `data/raw_posts.json`) z projektu odstránené.
* [x] **Fáza 2 — Kurácia, štruktúrovanie a SK/EN preklad:** Hotové.
  * Vyradených 23 príspevkov (14 WIP / ochutnávok / ne-nožov + 9 nečíslovaných prerábok / kupovaných čepelí podľa rozhodnutia autora).
  * Rozdelených 10 príspevkov s 2–3 nožmi (overené aj vizuálne cez kontaktné náhľady).
  * Vygenerovaná a zvalidovaná finálna databáza [`data/noze.json`](data/noze.json) (**103 nožov**, 0 chýb validácie) a čistá štruktúra obrázkov `images/knives/<id>/` (**683 párov WebP, 138,0 MB**).
* [x] **Fáza 3 — Návrh a tvorba webu:** Hotové. Vytvorený a vizuálne overený (desktop + mobil) responzívny tmavý remeselný statický web (`index.html`, `galeria.html`, `noz.html`, `css/style.css`, `js/i18n.js`, `js/app.js`) v jednotnej vizuálnej identite s `mj-knives-reel`:
  * Logo podpisu `mj` vyexportované z `mj-knives-reel` do `assets/mj-logo.png` (72 px v hlavičke) + `favicon.png` / `apple-touch-icon.png`.
  * Dvojjazyčné rozhranie **SK / EN** (*Nože Janovič* / *Janovic knives*) s automatickou detekciou jazyka podľa krajiny (SK/CZ → `sk`, ostatné krajiny → `en` — časová zóna, jazyk/región prehliadača a IP geolokácia `api.country.is` + záložný `get.geojs.io`) a manuálnym prepínačom v hlavičke.
  * Hero sekcia so zjednodušenou štatistikou **`100+` vyrobených nožov** a čistým **5-obrázkovým panoramatickým caruselom** (`#103`, `#096`, `#088`, `#078`, `#090` — bez popisov a bez prekliku, plynulý crossfade, indikátory, podpora swipe), sekcia *Aktuálne nože* (voľný kus `#106` s cenou `160 €`, automatické skrytie ceny po prepnutí na `"sold"`, dopytový kontaktný formulár napojený na **Web3Forms** s `mailto:` fallbackom), sekcia *Vyrobené nože* výlučne pre predané kusy (`"status": "sold"`, bez duplicity s voľnými nožmi) — na úvodnej stránke 3×3 výber 9 najnovších predaných nožov s preklikom v tom istom okne na samostatnú stránku **`galeria.html`** (kompletný archív všetkých predaných nožov s filtrami ukladanými do URL a vyhľadávaním) a samostatnou responzívnou stránkou detailu **`noz.html?id=<id>`** (fotogaléria, technické parametre, dopytový formulár a celoobrazovkový lightbox), sekcia *O mne* s okrúhlym portrétnym medailónom (`assets/maros-janovic.webp`) a čistou fotografiou čepele so značkou `mj`, a *Kontakt* (e-mail, dopytový formulár, FB, IG, bez odkazov na `knife.cz`).
* [x] **Fáza 4 — Pomocný skript na správu a lokálne testovanie webu:** Hotové. Lokálny webový správca `scripts/add_knife.py` (+ rozhranie `scripts/admin_ui.html` a Windows spúšťač `_SPRAVA-NOZOV.bat`) s drag & drop nahrávaním fotiek do WebP (`full` + `thumb` bez EXIF), výberom poradia a titulnej fotky, zadávaním ceny (`price_eur`, zobrazuje sa na webe iba pri stave `available`), úpravou existujúcich nožov, 1-klik prepínaním stavu `available` ↔ `sold`, automatickým SK→EN prekladom (Google Gemini API alebo bezplatný prekladač + lokálny nožiarsky slovník) a automatickou validáciou.
* [x] **Fáza 5a — Git repozitár, publikovanie na GitHub Pages a 1-klik upload:** Hotové. Lokálny Git repozitár inicializovaný v `C:\mj-knives_web` (Git 2.56.1 + Git Credential Manager, vetva `main`), prepojený na verejný repozitár [`marosjanovic-prog/mj-knives_web`](https://github.com/marosjanovic-prog/mj-knives_web) (overené vylúčenie `images/posts/`, `data/raw_posts.json`, `data/.noze.backup.json`, `scripts/scrape_knife_cz.py` a `scripts/.env.local` cez `.gitignore`). Web je publikovaný naživo cez **GitHub Pages** s HTTPS na adrese **`https://marosjanovic-prog.github.io/mj-knives_web/`** a pripravený je 1-klik spúšťač **`publikovat-web.bat`**.
* [x] **Fáza 5b — SEO základ a pripojenie vlastnej domény (`janovicknives.com`):** Hotové. Doména `janovicknives.com` pripojená cez DNS Websupport (`4× A` + `CNAME` pre `www`) na GitHub Pages so zapnutým `Enforce HTTPS` (`CNAME` súbor v repozitári); doplnené `canonical`, `hreflang`, absolútne Open Graph + Twitter Card meta tagy s dedikovaným náhľadom `assets/og-cover.jpg`, `JSON-LD` (`Person` + `WebSite` + `CollectionPage` so `sameAs` na FB/IG), `robots.txt` a `sitemap.xml`. *(Zostáva už len jednorazová registrácia `https://janovicknives.com/` v Google Search Console.)*
* [x] **Fáza 5c — Mobilná optimalizácia a prechod na samostatné stránky (`noz.html`, `galeria.html` v tom istom okne):** Hotové. Detail noža presunutý z fixného modálneho okna na samostatnú responzívnu stránku **`noz.html?id=<id>`** (2 stĺpce na desktope, 1 stĺpec s prirodzeným scrollovaním na mobile, kontextové tlačidlo *← Späť*, horná aj spodná navigácia predchádzajúci/ďalší nôž, spätná kompatibilita starých `#knife-<id>` odkazov a upravený preklik zo správcu `scripts/admin_ui.html`). Galéria **`galeria.html`** sa otvára v tom istom okne (z horného aj mobilného menu, tlačidla *Pozrieť archív* aj *Zobraziť všetky →*) a ukladá aktívne filtre do URL parametrov (`category`, `steel`, `sort`, `q`), aby zostali zachované pri kroku Späť. Celoobrazovkový `#lightbox` a dopytový `#inquiry-modal` používajú `100dvh` + `env(safe-area-inset-*)` a zatvárajú sa na mobile prirodzene tlačidlom/gestom Späť (`popstate`).
* [x] **Fáza 5d — Zobrazenie celého noža bez orezania na kartách galérie:** Hotové. Karty nožov (`.knife-card-media` / `.knife-card-img` a `.available-card` v `css/style.css`) upravené na pomer **`3:2`** s **`object-fit: contain`** na tmavom pozadí `#111110`, takže na žiadnom noži sa neorezáva hrot ani rukoväť (širšie fotky majú hore a dole čisté tmavé pruhy). Pre jediné dva nože s titulnou fotkou na výšku (`#104` a `#105`) boli vygenerované otočené náhľady naležato s hrotom doprava (`images/covers/104_thumb.webp`, `images/covers/105_thumb.webp`, prepojené cez voliteľné pole `"cover"` v `data/noze.json` a podporované v `js/app.js` aj `scripts/add_knife.py`), pričom na detaile `noz.html` zostávajú pôvodné fotky na výšku nezmenené. Všetky ostatné prvky dizajnu zostali v pôvodnej podobe (záloha pôvodného stavu uložená aj pod Git tagom `v1-povodny-web`).

---

## 3. Štruktúra projektu (`C:\mj-knives_web`)

```text
C:\mj-knives_web\
├── index.html                   # Úvodná stránka statického SK/EN webu (hero carusel, voľné nože, 3×3 výber 9 predaných nožov, o mne, kontakt)
├── galeria.html                 # Samostatná stránka kompletnej galérie predaných nožov s filtrami (otvára sa v tom istom okne)
├── noz.html                     # Samostatná responzívna stránka detailu noža (?id=<id>, fotogaléria, parametre, dopyt, lightbox)
├── CNAME                        # Vlastná doména pre GitHub Pages (janovicknives.com)
├── robots.txt                   # Pravidlá indexovania pre vyhľadávače + odkaz na sitemap
├── sitemap.xml                  # Mapa stránok pre Google Search Console
├── SPRAVA-WEBU.md               # Praktický prevádzkový manuál pre majiteľa webu (pridávanie nožov, publikovanie, DNS, obnova)
├── README.md                    # Technická a vývojová dokumentácia projektu
├── .gitignore                   # Ignoruje lokálne súbory správcu (.env.local, zálohu, dočasné uploady), _navrh na upravu/ a Python cache
├── requirements.txt             # Python závislosti pre správcu nožov (requests, Pillow)
├── assets/
│   ├── mj-logo.png              # Transparentný podpis „mj“ (vyexportovaný z mj-knives-reel)
│   ├── maros-janovic.webp       # Portrét autora pre sekciu O mne
│   ├── og-cover.jpg             # Náhľadový obrázok (1600×700 JPEG) pre zdieľanie na Facebooku/Instagrame
│   ├── favicon.png              # Ikona prehliadača (64×64)
│   └── apple-touch-icon.png     # Ikona pre mobilné zariadenia (180×180)
├── css/
│   └── style.css                # Tmavý remeselný dizajn (desktop + mobil, detail noža, dopytový modal, lightbox s 100dvh a safe-area)
├── js/
│   ├── i18n.js                  # Kompletný SK/EN slovník rozhrania, formulára a textov
│   └── app.js                   # Načítanie data/noze.json, hero carusel, cena, dopytový modal (Web3Forms), auto-jazyk (SK/CZ), URL filtre galérie, detail noža (noz.html), lightbox a popstate navigácia
├── data/
│   └── noze.json                # FINÁLNA SK/EN databáza 103 nožov pre web (verzované v Gite)
├── images/
│   ├── covers/                  # Otočené náhľady naležato (720×480 WebP) pre karty nožov s titulnou fotkou na výšku (#104, #105)
│   └── knives/                  # FINÁLNE WebP fotky pre web (103 priečinkov, 138 MB, verzované)
│       ├── 001/
│       │   ├── 01.webp          # Plná fotka (max 1600 px, WebP kvalita 82 %, bez EXIF)
│       │   ├── 01_thumb.webp    # Náhľad pre mriežku (max 600 px, WebP kvalita 78 %, bez EXIF)
│       │   └── ...
│       ├── 007a/
│       ├── 007b/
│       └── 106/
├── _SPRAVA-NOZOV.bat            # Dvojklikateľný spúšťač lokálneho správcu nožov + živý náhľad webu (Windows)
├── publikovat-web.bat           # 1-klik publikovanie na GitHub Pages (validácia + commit + push)
└── scripts/
    ├── add_knife.py             # Lokálny webový správca nožov (pridanie, úprava, stav, SK->EN preklad)
    ├── admin_ui.html            # Webové rozhranie správcu nožov
    └── finalize_knives.py       # Validátor schémy data/noze.json a existencie fotiek images/knives/
```

---

## 4. Dátová štruktúra `data/noze.json`

Súbor má dva koreňové kľúče: `meta` (metadáta + preklady názvov kategórií) a `knives` (chronologické pole 103 nožov od `001` po `106`).

### Štatistiky aktuálneho datasetu
* **Počet nožov:** `103` (čísla `1–106`; duplicitné `#7` uložené pod unikátnymi ID `007a` a `007b`; chýbajúce čísla `5, 6, 83, 98` zodpovedajú nečíslovaným/vyradeným príspevkom).
* **Počet fotiek:** `683` párov (`full` + `thumb` = 1 366 `.webp` súborov, spolu **138,0 MB**). Prvá fotka (`01.webp` / `01_thumb.webp`) je vždy hlavná titulná fotka daného noža. Pre karty nožov s titulnou fotkou na výšku (`#104`, `#105`) možno v zázname použiť voliteľné pole `"cover"` (napr. `"images/covers/104_thumb.webp"`), ktoré sa použije iba na kartách galérie a `scripts/add_knife.py` ho pri úpravách automaticky zachováva.
* **Stav (`status`) a cena (`price_eur`):** Povolené hodnoty stavu sú `"sold"` a `"available"`. Voliteľné kladné číslo `price_eur` (napr. `160` pre nôž `#106`) sa zadáva v správcovi nožov a na verejnom webe sa striktne zobrazuje **iba pri stave `"available"`** (po prepnutí na `"sold"` z webu okamžite zmizne).
* **Kategórie (`category`):** Povolené kódy `outdoor` (77), `puukko` (12), `edc` (11), `kitchen` (3), `hunting` (0), `neck` (0), `other` (0).
* **Ocele (`specs.steel`):** `Elmax` (45), `N690` (28), `D2` (13), `19312` (9), `RWL-34` (5), `Sleipner` (3).

### Príklad jedného záznamu v `data/noze.json`
```json
{
  "id": "106",
  "number": 106,
  "name": {
    "sk": "Lesný kuchyňák",
    "en": "Camp Chef"
  },
  "category": "kitchen",
  "date": "2026-10-05",
  "status": "available",
  "price_eur": 160,
  "specs": {
    "steel": "Sleipner",
    "hardness_hrc": null,
    "construction": null,
    "blade_finish": null,
    "grind": {
      "sk": "plochý, vysoký do tenka (na špičke mierne hrubší)",
      "en": "high thin flat grind (slightly thicker at the tip)"
    },
    "blade_thickness_mm": 4.2,
    "overall_length_cm": 27.0,
    "blade_length_cm": 14.5,
    "weight_g": null,
    "handle": {
      "sk": "stabilizovaný špaltovaný buk, potravinárska nerezová oceľ",
      "en": "stabilized spalted beech, food-grade stainless steel"
    },
    "hardware": null,
    "sheath": {
      "sk": "hovädzia koža",
      "en": "cowhide leather"
    }
  },
  "description": {
    "sk": "Lesný kuchyňák navrhnutý tak, aby okrem prípravy jedla zvládol aj hrubšiu prácu v prírode. Má vysoký tenký plochý výbrus so zosilnenou špičkou kvôli odolnosti.",
    "en": "A camp chef knife designed to handle both food preparation and heavier outdoor tasks. Features a high, thin flat grind with a reinforced tip for added durability."
  },
  "images": [
    {
      "full": "images/knives/106/01.webp",
      "thumb": "images/knives/106/01_thumb.webp"
    }
  ],
  "source_post_id": 1346847,
  "source_url": "https://www.knife.cz/Default.aspx?tabid=53&g=posts&m=1346847#1346847"
}
```

> **Poznámka pre frontend webu:** Polia v `specs` aj pole `name` môžu mať hodnotu `null` (ak daný údaj pri staršom noži nebol uvedený). UI by malo prázdne (`null`) parametre čisto vynechať a zobrazovať len vyplnené hodnoty. Zoznam nožov v galérii je vhodné radiť predvolene **od najnovšieho (`#106` → `#1`)**.

---

## 5. Používanie skriptov

### Prostredie a závislosti
Lokálne prostredie: Python 3 (`Pillow` s podporou WebP a `requests`).
```powershell
python -m pip install -r requirements.txt
```

### Lokálne testovanie webu a správa obsahu (Windows spúšťač)
* **`_SPRAVA-NOZOV.bat`** — jedným dvojklikom spustí lokálny server bez cache a otvorí rozhranie správcu nožov (`http://127.0.0.1:8089/`). Živý náhľad webu (`http://127.0.0.1:8089/web/`, pre anglickú verziu `?lang=en`) sa otvorí priamo z hornej lišty odkazom *„Náhľad webu ↗“*. *(Akékoľvek zmeny uložené v správcovi — pridanie noža, cena, prepnutie `Voľný` ↔ `Predaný` — sa po obnovení stránky `F5` okamžite prejavia na webe.)*

Prípadne spustenie z PowerShell:
```powershell
python scripts/add_knife.py                  # otvorí správcu nožov (rovnaké ako _SPRAVA-NOZOV.bat)
python scripts/add_knife.py --open both      # otvorí web aj správcu naraz
python scripts/add_knife.py --open web       # otvorí iba náhľad webu
python scripts/add_knife.py --port 8089 --no-browser
```
* **Nový nôž a cena:** automaticky navrhne ďalšie číslo (`#107`) a dnešný dátum, umožní zadať cenu v EUR (na webe sa zobrazuje **iba pri stave `Voľný`**, po prepnutí na `Predaný` sa automaticky skryje), ponúka našeptávač ocelí a materiálov z existujúcej databázy, pretiahnuté fotky hneď skonvertuje do WebP (`1600 px` kvalita 82 % + `600 px` kvalita 78 %, automatická EXIF rotácia, bez EXIF metadát) a umožní nastaviť titulnú fotku (`01.webp`) aj poradie (drag & drop alebo tlačidlá `←`, `→`, `★`).
* **Automatický SK → EN preklad:** kliknutím na *„✨ Preložiť SK → EN“* doplní anglické polia s možnosťou ručnej úpravy pred uložením.
  * Bez nastavenia používa lokálny nožiarsky slovník vyťažený z `data/noze.json` + bezplatný prekladač.
  * Pre najvyššiu kvalitu nožiarskej angličtiny (`gemini-2.5-flash`) stačí zadať vlastný **Google Gemini API kľúč** priamo v hornej lište rozhrania (uloží sa len lokálne do ignorovaného `scripts/.env.local`) alebo cez systémovú premennú `GEMINI_API_KEY`.
* **Rýchle prepínanie stavu a úpravy:** v ľavom katalógu jedným klikom prepneš `Voľný` (`available`) ↔ `Predaný` (`sold`), alebo kliknutím na nôž upravíš jeho texty, parametre a fotky (pri zmene poradia existujúcich fotiek sa WebP súbory iba bezpečne skopírujú bez opätovnej kompresie). Ukladať možno aj skratkou `Ctrl+S`.
* **Bezpečnosť zápisu a validácia:** pred každým uložením sa spustí validácia cez `scripts/finalize_knives.py`, vytvorí sa lokálna záloha `data/.noze.backup.json` a `data/noze.json` sa zapíše atómovo (aktualizuje aj `meta.total_knives` a `meta.generated_at`).

### Validácia `data/noze.json`
Po každej ručnej úprave `data/noze.json` (napr. prepnutie noža na `"available"` alebo pridanie nového záznamu) over platnosť schémy a existenciu všetkých obrázkov:
```powershell
python scripts/finalize_knives.py
```

---

## 6. Lokálny náhľad webu, publikovanie na GitHub Pages a ďalšie kroky

### Lokálny náhľad
Pre rýchle lokálne otestovanie webu aj správcu obsahu stačí dvojkliknúť na **`_SPRAVA-NOZOV.bat`** a v hornej lište kliknúť na *„Náhľad webu ↗“*.

Ak chceš spustiť iba čisto statický náhľad webu bez správcu (prehliadače blokujú `fetch('data/noze.json')` cez `file://`):
```powershell
python -m http.server 8088 --bind 127.0.0.1
```
Následne otvor v prehliadači adresu `http://127.0.0.1:8088/`.

### Publikovanie a aktualizácia živého webu (GitHub Pages)
* **GitHub repozitár:** `https://github.com/marosjanovic-prog/mj-knives_web` (vetva `main`, nasadenie z `/ (root)`).
* **Živý web (HTTPS):** `https://janovicknives.com/` (automatické presmerovanie z `www.janovicknives.com` aj z pôvodnej adresy `github.io`).
* **Rýchle publikovanie na 1 klik (odporúčané):** po uložení zmien v `_SPRAVA-NOZOV.bat` (alebo po úprave súborov webu) stačí dvojkliknúť na **`publikovat-web.bat`**:
  1. Automaticky skontroluje platnosť `data/noze.json` a všetkých fotiek (`scripts/finalize_knives.py`).
  2. Zistí zmenené súbory, vytvorí commit s aktuálnym dátumom a časom (napr. `Aktualizacia webu (2026-12-19 10:05)`) a odošle ho na GitHub (`git push`).
  3. Zmeny sa na živom webe prejavia približne do 1–2 minút. *(Voliteľne možno z príkazového riadku zadať aj vlastný popis commitu: `publikovat-web.bat "Pridany noz 107"`.)*
* **Manuálne odoslanie z PowerShell (alternatíva):**
```powershell
cd C:\mj-knives_web
git status
git add .
git commit -m "Aktualizacia katalogu nozov"
git push
```

### Voliteľné ďalšie kroky po spustení domény
* **Google Search Console:** pridať vlastnú doménu `janovicknives.com` (overenie cez TXT záznam v DNS Websupportu) a odoslať `https://janovicknives.com/sitemap.xml`.
* **Overenie zdieľania na sociálnych sieťach:** otestovať odkaz `https://janovicknives.com/` v *Facebook Sharing Debugger* (overí načítanie `assets/og-cover.jpg`).
* **Rýchla kontrola obsahu:** skúšobné odoslanie dopytu cez formulár (*Web3Forms*) priamo na `https://janovicknives.com/` a priebežná aktualizácia stavu/ceny voľných nožov cez `_SPRAVA-NOZOV.bat` + `publikovat-web.bat`.
