# Nože Janovič / Janovic knives

Osobný portfóliový web hobby nožiara **Maroša Janoviča** (značka *mj*), publikovaný na **[https://janovicknives.com/](https://janovicknives.com/)** cez **GitHub Pages**.

> **Praktický návod na každodennú správu nožov, publikovanie a obnovu na novom PC** nájdeš v **[`SPRAVA-WEBU.md`](SPRAVA-WEBU.md)**.

---

## 1. Prehľad webu

- **Statický dvojjazyčný web (SK / EN):** čisté HTML, CSS a JavaScript bez frameworkov. Jazyk sa zvolí automaticky podľa krajiny (SK/CZ → `sk`, ostatné krajiny → `en`) s možnosťou manuálneho prepnutia v hlavičke alebo cez `?lang=sk` / `?lang=en`.
- **Stránky a navigácia (sticky horné menu na PC):**
  - **`index.html`** — úvodný panoramatický carusel, sekcia *Aktuálne nože* (1 kus: fotka vedľa popisu; 2 kusy: 2-stĺpcová mriežka; 3+ kusy: 2 najnovšie + tlačidlo na `aktualne.html`), sekcia *Vyrobené nože* (6 najnovších predaných kusov + tlačidlo *„Zobraz všetky nože“*), sekcia *O mne* a *Kontakt* (e-mail, dopytový formulár, Facebook, Instagram, WhatsApp).
  - **`aktualne.html`** — kompletný prehľad aktuálne voľných nožov (`status: "available"`) v 2-stĺpcovej mriežke s cenou (`Cena:` / `Price:`), dopytovým formulárom (*Web3Forms* + `mailto:` fallback) a automatickým filtrom nad 3 kusy.
  - **`galeria.html`** — archív vyrobených (predaných) nožov (`status: "sold"`) zoskupený podľa rokov s filtrovaním ukladaným do URL (kategória, oceľ, vyhľadávanie, zoradenie).
  - **`noz.html?id=<id>`** — detail noža s fotogalériou, celoobrazovkovým lightboxom, technickými parametrami, dopytovým formulárom (pri voľných kusoch) a návratom späť podľa pôvodu (`from`).

---

## 2. Štruktúra projektu

```text
mj-knives_web/
├── index.html              # Úvodná stránka
├── aktualne.html           # Podstránka aktuálne voľných nožov
├── galeria.html            # Archív vyrobených nožov s filtrami
├── noz.html                # Detail noža (?id=<id>)
├── CNAME                   # Vlastná doména (janovicknives.com)
├── robots.txt              # Pravidlá pre vyhľadávače
├── sitemap.xml             # Mapa stránok
├── README.md               # Technická dokumentácia projektu
├── SPRAVA-WEBU.md          # Prevádzkový manuál (správa obsahu, publikovanie, DNS)
├── requirements.txt        # Python závislosti pre lokálneho správcu (requests, Pillow)
├── _SPRAVA-NOZOV.bat       # Spúšťač lokálneho správcu nožov + živý náhľad webu
├── publikovat-web.bat      # 1-klik validácia, commit a push na GitHub Pages
├── assets/                 # Vektorové/PNG logo mj, portrét autora, og-cover.jpg, favikony
├── css/style.css           # Štýly celého webu (tmavý dizajn, responzivita, lightbox, modaly)
├── js/
│   ├── i18n.js             # Dvojjazyčné texty (SK / EN)
│   └── app.js              # Logika webu, katalógu, filtrov, detailu a formulára
├── data/
│   └── noze.json           # Databáza všetkých nožov (SK / EN)
├── images/
│   ├── knives/<id>/        # Optimalizované WebP fotky (01.webp max 1600 px + 01_thumb.webp max 600 px, bez EXIF)
│   └── covers/             # Otočené landscape náhľady (<id>_thumb.webp, max 1200 px) pre nože s titulnou fotkou na výšku
└── scripts/
    ├── add_knife.py        # Lokálny server a API správcu nožov
    ├── admin_ui.html       # Webové rozhranie správcu nožov
    └── finalize_knives.py  # Validátor data/noze.json a obrázkov
```

---

## 3. Databáza `data/noze.json`

Súbor obsahuje koreňové objekty `meta` (preklady kategórií, počet a dátum úpravy) a `knives` (zoznam nožov).

- **`status`:** `"available"` (zobrazuje sa v *Aktuálnych nožoch* vrátane ceny) alebo `"sold"` (zobrazuje sa v *Vyrobených nožoch* bez ceny).
- **`category`:** `outdoor`, `puukko`, `edc`, `kitchen`, `hunting`, `neck`, `other`.
- **`price_eur`:** kladné číslo alebo `null` (verejne viditeľné iba pri stave `"available"`).
- **`images`:** zoznam párov `{ "full", "thumb" }`; prvá položka (`01.webp`) je titulná fotka.
- **`cover` / `cover_size`:** voliteľný otočený landscape náhľad (`images/covers/<id>_thumb.webp`) generovaný automaticky pri titulnej fotke na výšku — používa sa v náhľadoch kariet (originál v detaile ostáva neotočený).
- **`specs` a `name`:** prázdne polia majú hodnotu `null` a frontend ich čisto vynecháva.

```json
{
  "id": "106",
  "number": 106,
  "name": { "sk": "Lesný kuchyňák", "en": "Camp Kitchen Knife" },
  "category": "kitchen",
  "date": "2026-10-05",
  "status": "available",
  "price_eur": 160,
  "specs": {
    "steel": "Sleipner",
    "hardness_hrc": null,
    "construction": null,
    "blade_finish": null,
    "grind": { "sk": "Vysoký tenký plochý výbrus", "en": "High thin flat grind" },
    "blade_thickness_mm": 4.2,
    "overall_length_cm": 27,
    "blade_length_cm": 14.5,
    "weight_g": null,
    "handle": { "sk": "Stabilizovaný špaltovaný buk", "en": "Stabilized spalted beech" },
    "hardware": null,
    "sheath": { "sk": "Hovädzia koža", "en": "Cowhide leather sheath" }
  },
  "description": {
    "sk": "Krátky slovenský popis noža…",
    "en": "Short English knife description…"
  },
  "images": [
    { "full": "images/knives/106/01.webp", "thumb": "images/knives/106/01_thumb.webp" }
  ],
  "cover_size": [600, 400]
}
```

---

## 4. Lokálna správa, validácia a publikovanie

### Inštalácia závislostí (Python 3)
```powershell
python -m pip install -r requirements.txt
```

### Správa nožov a lokálny náhľad
- Dvojklik na **`_SPRAVA-NOZOV.bat`** (alebo `python scripts/add_knife.py`) spustí lokálneho správcu na `http://127.0.0.1:8089/` a živý náhľad webu na `http://127.0.0.1:8089/web/`.
- Správca automaticky konvertuje fotky do WebP bez EXIF, pri portrait titulnej fotke ponúkne 3:2 náhľad otočenia do landscape (`images/covers/`), prekladá polia SK → EN (cez Gemini API alebo lokálny slovník + bezplatný prekladač) a pred každým uložením zvaliduje `data/noze.json`.

### Validácia a publikovanie
```powershell
python scripts/finalize_knives.py
```
Na publikovanie na GitHub Pages stačí dvojkliknúť na **`publikovat-web.bat`** (spustí validáciu, vytvorí commit a odošle zmeny do vetvy `main`).
