# Správa webu Nože Janovič (`janovicknives.com`)

Praktický manuál pre bežnú správu obsahu, zverejňovanie zmien, údržbu domény a obnovu na novom počítači.  
*(Technické detaily, štruktúru databázy a vývojovú históriu nájdeš v [`README.md`](README.md).)*

---

## 1. Bežná práca: pridanie noža, zmena ceny alebo stavu

Na celú správu obsahu stačia v priečinku `C:\mj-knives_web\` **dva dvojkliky**:

### Krok A — Úprava nožov a lokálna kontrola
1. Dvojklikni na **`_SPRAVA-NOZOV.bat`**.
   - Automaticky sa v prehliadači otvorí **Správca nožov** (`http://127.0.0.1:8089/`).
   - Živý **náhľad webu** pred zverejnením si kedykoľvek otvoríš kliknutím na tlačidlo **„Náhľad webu ↗“** v hornej lište Správcu (`http://127.0.0.1:8089/web/` — anglickú verziu skontroluješ pridaním `?lang=en`).
2. V Správcovi nožov môžeš:
   - **Pridať nový nôž:** automaticky navrhne ďalšie číslo a dnešný dátum. Fotky stačí pretiahnuť myšou — skript ich sám zmenší do formátu WebP a odstráni EXIF metadáta. Prvá fotka (`★`) je vždy titulná.
   - **Automatické otočenie fotky na výšku:** ak je titulná fotka na výšku (portrait), pod fotkami sa zobrazí 3:2 náhľad karty — predvolene sa otočí o `+90°` naležato (jedným klikom vieš prepnúť smer na `-90°` alebo otáčanie vypnúť). Otočený náhľad sa automaticky použije v *Aktuálnych nožoch* aj v *Galérii predaných nožov*, pričom originál na detaile noža ostane na výšku.
   - **Nastaviť cenu:** pole **Cena (€)** sa na verejnom webe zobrazuje **len pri stave `Voľný`** (vo formáte `Cena: 160 €` / `Price: €160`). Po prepnutí na `Predaný` cena z webu okamžite zmizne.
   - **Preložiť do angličtiny:** klikni na **„✨ Preložiť SK → EN“** a skontroluj/uprav anglické polia.
   - **Prepnúť stav `Voľný` ↔ `Predaný`:** v ľavom zozname stačí 1 klik na odznak stavu pri konkrétnom noži.
   - **Uložiť:** tlačidlo **Uložiť** (alebo `Ctrl+S`). Pred uložením sa vždy automaticky overí platnosť dát a vytvorí sa lokálna záloha `data/.noze.backup.json`.
3. Prepni sa na kartu **Náhľad webu** a stlač **`F5`** — hneď vidíš výsledok.
4. Po skončení zavri čierne okno príkazového riadku (tým vypneš lokálny server).

### Krok B — Zverejnenie zmien na živý web
1. Dvojklikni na **`publikovat-web.bat`**.
2. Skript sám:
   - skontroluje správnosť `data/noze.json` a všetkých fotiek,
   - uloží zmeny do Gitu s aktuálnym dátumom a časom,
   - nahrá ich na GitHub.
3. Živý web na **[https://janovicknives.com/](https://janovicknives.com/)** sa aktualizuje približne do **1–2 minút**.

---

## 2. Kde zmeniť texty, kontakt a fotky na úvodnej stránke

| Čo chceš zmeniť | Kde sa to nachádza | Poznámka |
| :--- | :--- | :--- |
| Text sekcie **O mne**, nadpisy, tlačidlá, formulár (SK aj EN) | `js/i18n.js` | Upraviť v sekcii `sk:` aj v sekcii `en:`. |
| **5 panoramatických fotiek** v úvodnom caruseli | `index.html` (časť `id="hero-slides"`) | Zmeň cesty `images/knives/XXX/01.webp` na vybrané fotky. |
| **Portrét autora** v sekcii O mne | `assets/maros-janovic.webp` | Nahraď súbor pod rovnakým názvom. |
| **Náhľadový obrázok** pri zdieľaní na Facebooku / WhatsAppe | `assets/og-cover.jpg` | JPEG `1600×700`; po zmene obnov cache cez [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/). |
| **E-mail, Facebook, Instagram, WhatsApp** | `index.html`, `aktualne.html`, `galeria.html`, `noz.html`, `js/app.js` | Pri zmene e-mailu treba vygenerovať aj nový kľúč vo Web3Forms (viď nižšie). WhatsApp odkaz používa formát `https://wa.me/421908627948`. |

Po akejkoľvek ručnej úprave súborov stačí znova otestovať cez **`_SPRAVA-NOZOV.bat`** (*Náhľad webu ↗*) a zverejniť cez **`publikovat-web.bat`**.

---

## 3. Prehľad služieb a nastavení (infraštruktúra)

Web je čisto statický a **prevádzka hostingu aj HTTPS je zadarmo** — platíš iba ročné predĺženie domény.

| Služba | Na čo slúži | Kde sa spravuje | Na čo nezabudnúť |
| :--- | :--- | :--- | :--- |
| **Websupport** | Registrácia domény `janovicknives.com` a DNS záznamy | [admin.websupport.sk](https://admin.websupport.sk/) | Predlžovať doménu 1× ročne. Nemaž DNS záznamy uvedené nižšie. |
| **GitHub Pages** | Hosting webu + bezplatný SSL/HTTPS certifikát + záloha kódu | [github.com/marosjanovic-prog/mj-knives_web](https://github.com/marosjanovic-prog/mj-knives_web) (`Settings → Pages`) | Custom domain: `janovicknives.com`, zaškrtnuté **Enforce HTTPS**. Súbor `CNAME` v projekte nemaž. |
| **Web3Forms** | Odosielanie dopytov z formulára *„Mám záujem“* na e-mail `maros.janovic@gmail.com` | [web3forms.com](https://web3forms.com/) (`WEB3FORMS_ACCESS_KEY` v `js/app.js`) | Bezplatný plán (250 správ/mesiac). Ak zmeníš prijímací e-mail, vygeneruj si nový Access Key a prepíš ho v `js/app.js`. |
| **Google Search Console** | Indexovanie v Googli a prehľad návštevnosti z vyhľadávania | [search.google.com/search-console](https://search.google.com/search-console) | Mapa stránok je `https://janovicknives.com/sitemap.xml`. |
| **Google Gemini API** *(voliteľné)* | Najkvalitnejší automatický SK → EN preklad nožiarskych popisov v Správcovi nožov | Zadáva sa v hornej lište `_SPRAVA-NOZOV.bat` (uloží sa len lokálne do `scripts/.env.local`) | Nie je povinné — bez kľúča funguje lokálny slovník + bezplatný prekladač. |

### Záloha platných DNS záznamov vo Websupporte (pre prípad potreby)
- **4× `A` záznam** pre hlavnú doménu (`@` / prázdny názov):
  - `185.199.108.153`
  - `185.199.109.153`
  - `185.199.110.153`
  - `185.199.111.153`
- **1× `CNAME` záznam** pre `www`:
  - `marosjanovic-prog.github.io`

---

## 4. Ako web obnoviť na novom počítači

Celý web, všetky fotky nožov aj nástroje na správu sú zálohované na GitHube. Na novom Windows PC stačí:

1. Nainštalovať **Git** a **Python 3** (pri inštalácii Pythonu zaškrtnúť *Add Python to PATH*).
2. Stiahnuť repozitár v PowerShell:
   ```powershell
   git clone https://github.com/marosjanovic-prog/mj-knives_web.git C:\mj-knives_web
   cd C:\mj-knives_web
   ```
3. Nainštalovať závislosti pre správcu nožov:
   ```powershell
   python -m pip install -r requirements.txt
   ```
4. Prihlásiť sa do GitHubu pri prvom spustení `publikovat-web.bat` (otvorí sa okno prihlásenia v prehliadači).

---

## 5. Riešenie najčastejších problémov

- **Po `publikovat-web.bat` ešte nevidím zmenu na `janovicknives.com`:**
  - Počkaj 1–2 minúty (GitHub Pages nasadzuje zmeny na pozadí) a obnov stránku natvrdo skratkou **`Ctrl + F5`**.
  - **Na mobile** si prehliadače často držia staršiu verziu v pamäti (GitHub Pages posiela cache **`max-age=600` = 10 minút**) — na okamžité overenie otvor web v **súkromnom/inkognito okne** alebo skontroluj zmenu po uplynutí 10 minút.
  - Priebeh nasadenia môžeš skontrolovať na GitHube v záložke **Actions** (zelená fajka = nasadené).
- **`publikovat-web.bat` hlási chybu pri `git push` (odmietnuté nahrávanie):**
  - Znamená to, že na GitHube vznikla zmena priamo cez web (napr. úprava nastavení Pages). Otvor PowerShell v `C:\mj-knives_web` a spusti:
    ```powershell
    git pull --rebase
    ```
  - Potom znova spusti `publikovat-web.bat`.
- **Pri zdieľaní odkazu na Facebooku sa zobrazuje starý obrázok alebo starý popis:**
  - Otvor [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/), vlož `https://janovicknives.com/` a klikni na **Scrape Again**.
- **Nechtiac som uložil zlý údaj v Správcovi nožov:**
  - Pred každým uložením sa vytvorí kópia pôvodného stavu v `data/.noze.backup.json` (stačí ju skopírovať na `data/noze.json`), alebo je celá história zmien uložená v Gite (`git log`).
