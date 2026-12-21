/* Bilingual UI dictionary (SK / EN) for Nože Janovič / Janovic knives */

window.MJ_I18N = {
  sk: {
    meta: {
      title: "Nože Janovič — Ručne vyrábané nože",
      availableTitle: "Aktuálne nože — Nože Janovič",
      galleryTitle: "Vyrobené nože — Nože Janovič",
      knifeTitle: "Detail noža — Nože Janovič",
      brandSuffix: "Nože Janovič",
      description:
        "Portfólio ručne vyrábaných nožov Maroša Janoviča (Nože Janovič). Outdoor, bushcraft, fínky, EDC a kuchynské nože od roku 2015."
    },
    a11y: {
      skipToContent: "Preskočiť na obsah",
      mainNav: "Hlavná navigácia",
      mobileNav: "Mobilná navigácia",
      langSwitch: "Výber jazyka",
      heroCarousel: "Galéria ručne vyrábaných nožov",
      heroDots: "Výber fotografie",
      heroImgAlt: "Ručne vyrábaný nôž — Nože Janovič",
      authorImgAlt: "Maroš Janovič — hobby nožiar",
      filterRegion: "Filtrovanie archívu nožov",
      categoryGroup: "Kategória nožov",
      clearSearch: "Vymazať vyhľadávanie",
      steelSelect: "Filtrovať podľa ocele",
      sortSelect: "Zoradenie nožov",
      expandPhoto: "Zobraziť fotku na celú obrazovku",
      photoThumbs: "Náhľady fotografií",
      lightbox: "Náhľad fotografie na celú obrazovku",
      menu: "Menu",
      close: "Zavrieť",
      prevPhoto: "Predchádzajúca fotka",
      nextPhoto: "Ďalšia fotka",
      prevKnife: "Novší nôž",
      nextKnife: "Starší nôž"
    },
    brand: {
      name: "Nože Janovič",
      tagline: "Ručná výroba · od 2015"
    },
    nav: {
      available: "Aktuálne nože",
      gallery: "Vyrobené nože",
      about: "O mne",
      contact: "Kontakt"
    },
    hero: {
      title: "Nože Janovič",
      lead:
        "Každý nôž vzniká ručne, kus po kuse, s dôrazom na čistý výbrus, spoľahlivú funkčnosť a poctivé materiály.",
      ctaAvailable: "Aktuálne nože",
      ctaGallery: "Pozrieť archív"
    },
    available: {
      title: "Aktuálne nože",
      subtitle:
        "Nože, ktoré sú momentálne voľné. V prípade záujmu mi napíšte cez krátky formulár alebo e-mailom.",
      pageSubtitle:
        "Všetky nože, ktoré sú momentálne voľné k odberu. Kliknutím na nôž zobrazíte všetky fotky a technické parametre.",
      badge: "Voľný",
      priceLabel: "Cena:",
      inquire: "Mám záujem",
      detailsBtn: "Detail a fotky",
      photosCount: (n) => `${n} ${n === 1 ? "fotka" : n < 5 ? "fotky" : "fotiek"}`,
      countLabel: (n) => {
        if (n === 1) return "1 voľný nôž";
        if (n >= 2 && n <= 4) return `${n} voľné nože`;
        return `${n} voľných nožov`;
      },
      showAllKnives: "Zobraziť všetky voľné nože",
      sortNewest: "Od najnovšieho",
      sortPriceAsc: "Od najlacnejšieho",
      sortPriceDesc: "Od najdrahšieho",
      emptyTitle: "Momentálne nie je voľný žiadny nôž.",
      emptyText:
        "Nože vznikajú postupne v malých sériách popri práci. Nové voľné kusy pridávam sem aj na Facebook a Instagram — pokojne si pozrite archív alebo mi napíšte.",
      emptyEmail: "Napísať správu",
      emptyGallery: "Pozrieť galériu",
      inquirySubject: (label, name) =>
        name ? `Záujem o nôž ${label} — ${name}` : `Záujem o nôž ${label}`,
      inquiryBody: (label, name) =>
        `Dobrý deň,\n\nzaujal ma voľný nôž ${label}${name ? ` (${name})` : ""}. Je ešte k dispozícii?\n\nĎakujem.`
    },
    gallery: {
      title: "Vyrobené nože",
      subtitle:
        "Kompletný archív nožov z mojej dielne od roku 2015. Kliknutím na nôž zobrazíte všetky fotky a technické parametre.",
      homeSubtitle:
        "Kompletný archív všetkých kusov s filtrovaním si môžete otvoriť v galérii.",
      backHome: "← Späť na úvodnú stránku",
      allCategories: "Všetky",
      allSteels: "Všetky ocele",
      searchLabel: "Vyhľadávanie",
      searchPlaceholder: "Hľadať číslo, názov, materiál…",
      steelLabel: "Oceľ",
      sortLabel: "Zoradenie",
      sortNewest: "Od najnovšieho",
      sortOldest: "Od najstaršieho",
      reset: "Zrušiť filtre",
      empty: "Zadaným filtrom nezodpovedá žiadny nôž.",
      counter: (shown, total) => `Zobrazených ${shown} z ${total}`,
      showAllKnives: "Zobraz všetky nože",
      untitled: (label) => `Nôž ${label}`
    },
    modal: {
      specsHeading: "Technické parametre",
      inquire: "Mám záujem o tento nôž",
      copyLink: "Kopírovať odkaz",
      copied: "Odkaz skopírovaný",
      fullscreen: "Celá obrazovka",
      sold: "Zadaný",
      available: "Voľný",
      specs: {
        steel: "Oceľ",
        hardness_hrc: "Tvrdosť",
        construction: "Konštrukcia",
        blade_finish: "Povrchová úprava",
        grind: "Výbrus",
        blade_thickness_mm: "Hrúbka čepele",
        overall_length_cm: "Celková dĺžka",
        blade_length_cm: "Dĺžka čepele",
        weight_g: "Hmotnosť",
        handle: "Rukoväť",
        hardware: "Kovanie / piny",
        sheath: "Puzdro"
      }
    },
    detail: {
      backToGallery: "← Späť do galérie",
      backToAvailable: "← Späť na aktuálne nože",
      backToHome: "← Späť na úvodnú stránku",
      prevKnife: "← Novší nôž",
      nextKnife: "Starší nôž →",
      dimOverall: "celková dĺžka",
      dimBlade: "čepeľ",
      dimThickness: "hrúbka",
      moreKnives: "Ďalšie nože z dielne",
      notFoundTitle: "Nôž sa nenašiel",
      notFoundText: "Požadovaný nôž v katalógu neexistuje alebo bol odkaz neúplný.",
      openGallery: "Otvoriť galériu",
      goHome: "Úvodná stránka"
    },
    about: {
      title: "O mne",
      subtitle: "Hobby dielňa, poctivé materiály a radosť z remesla.",
      p1: "Volám sa Maroš Janovič a výrobe nožov sa venujem ako hobby popri práci už od roku 2015. Úplne prvý nôž som vyrobil doma „na kolene“ iba pomocou pilníka a brúsnych papierov — a odvtedy ma toto remeslo nepustilo.",
      p2: "Za vyše desaťročie prešlo mojou dielňou viac ako sto nožov — prevažne outdoorových a bushcraftových, ale aj fínok, menších EDC nožov či nožov do lesnej kuchyne. Pracujem s overenými oceľami ako Elmax, N690, D2, Sleipner či RWL-34, prírodným aj stabilizovaným drevom, G10 a koženými puzdrami.",
      p3: "Každý nôž vzniká kus po kuse s dôrazom na čistý výbrus, dobrú ergonómiu a spoľahlivú funkčnosť v praxi. Táto stránka slúži ako prehľad mojej doterajšej tvorby a aktuálne voľných kusov.",
      pillar1: "Originálnych nožov od roku 2015",
      pillar2: "Overené nástrojové a práškové ocele",
      pillar3: "Kusová práca bez sériovej výroby"
    },
    contact: {
      title: "Kontakt",
      subtitle:
        "Ak vás niektorý voľný nôž zaujal alebo sa chcete na čokoľvek opýtať, ozvite sa mi priamo e-mailom alebo cez sociálne siete.",
      writeMessage: "Napísať správu",
      copyEmail: "Kopírovať",
      emailCopied: "Skopírované"
    },
    inquiry: {
      title: "Nezáväzný dopyt",
      generalTitle: "Napísať správu",
      generalSubject: "Správa z webu Nože Janovič",
      nameLabel: "Vaše meno",
      namePlaceholder: "napr. Ján Novák",
      emailLabel: "Váš e-mail",
      emailPlaceholder: "vas@email.sk",
      phoneLabel: "Telefón",
      phonePlaceholder: "+421 900 000 000",
      optional: "(voliteľné)",
      messageLabel: "Správa",
      messagePlaceholder: "Napíšte mi svoju otázku alebo správu…",
      submit: "Odoslať správu",
      submitting: "Odosielam…",
      cancel: "Zrušiť",
      successTitle: "Správa bola odoslaná",
      successText:
        "Ďakujem za záujem. Vaša správa prišla na môj e-mail a ozvem sa vám čo najskôr.",
      closeBtn: "Zavrieť",
      directPrefix: "Alebo mi napíšte priamo na",
      errName: "Prosím, zadajte vaše meno.",
      errEmail: "Prosím, zadajte platnú e-mailovú adresu.",
      errMessage: "Prosím, napíšte krátku správu.",
      errSend: "Nepodarilo sa odoslať formulár cez internet. Môžete mi správu poslať priamo e-mailom:",
      errNotConfigured:
        "Odosielanie cez formulár ešte čaká na aktiváciu kľúča. Správu môžete ihneď odoslať cez svoj e-mail:",
      openEmailClient: "Otvoriť v e-mailovom kliente →"
    },
    footer: {
      backToTop: "Hore ↑"
    },
    months: [
      "január",
      "február",
      "marec",
      "apríl",
      "máj",
      "jún",
      "júl",
      "august",
      "september",
      "október",
      "november",
      "december"
    ]
  },

  en: {
    meta: {
      title: "Janovic knives — Handmade Knives",
      availableTitle: "Available Knives — Janovic knives",
      galleryTitle: "Made Knives Gallery — Janovic knives",
      knifeTitle: "Knife Detail — Janovic knives",
      brandSuffix: "Janovic knives",
      description:
        "Portfolio of handmade knives by Maroš Janovič (Janovic knives). Outdoor, bushcraft, puukko, EDC, and camp kitchen knives crafted since 2015."
    },
    a11y: {
      skipToContent: "Skip to content",
      mainNav: "Main navigation",
      mobileNav: "Mobile navigation",
      langSwitch: "Language switcher",
      heroCarousel: "Handmade knives showcase",
      heroDots: "Select photo",
      heroImgAlt: "Handmade knife — Janovic knives",
      authorImgAlt: "Maroš Janovič — hobby knifemaker",
      filterRegion: "Filter knife archive",
      categoryGroup: "Knife categories",
      clearSearch: "Clear search",
      steelSelect: "Filter by steel",
      sortSelect: "Sort knives",
      expandPhoto: "View photo fullscreen",
      photoThumbs: "Photo thumbnails",
      lightbox: "Fullscreen photo viewer",
      menu: "Menu",
      close: "Close",
      prevPhoto: "Previous photo",
      nextPhoto: "Next photo",
      prevKnife: "Newer knife",
      nextKnife: "Older knife"
    },
    brand: {
      name: "Janovic knives",
      tagline: "Handmade · since 2015"
    },
    nav: {
      available: "Available",
      gallery: "Gallery",
      about: "About",
      contact: "Contact"
    },
    hero: {
      title: "Janovic knives",
      lead:
        "Every knife is crafted by hand, one piece at a time, with focus on clean grinds, reliable performance, and honest materials.",
      ctaAvailable: "Available Knives",
      ctaGallery: "Browse Archive"
    },
    available: {
      title: "Available Knives",
      subtitle:
        "Pieces currently available. If a knife catches your eye, please reach out via the inquiry form or by email.",
      pageSubtitle:
        "All pieces currently available from my workshop. Click any knife to view full photos and technical specifications.",
      badge: "Available",
      priceLabel: "Price:",
      inquire: "Inquire",
      detailsBtn: "Details & Photos",
      photosCount: (n) => `${n} ${n === 1 ? "photo" : "photos"}`,
      countLabel: (n) => (n === 1 ? "1 available knife" : `${n} available knives`),
      showAllKnives: "Show all available knives",
      sortNewest: "Newest first",
      sortPriceAsc: "Price: low to high",
      sortPriceDesc: "Price: high to low",
      emptyTitle: "No knives are available right now.",
      emptyText:
        "Knives are made one by one in my free time. Whenever a new piece becomes available, I post it here as well as on Facebook and Instagram — feel free to browse the archive or reach out.",
      emptyEmail: "Send a message",
      emptyGallery: "Browse gallery",
      inquirySubject: (label, name) =>
        name ? `Inquiry about knife ${label} — ${name}` : `Inquiry about knife ${label}`,
      inquiryBody: (label, name) =>
        `Hello,\n\nI am interested in the available knife ${label}${name ? ` (${name})` : ""}. Is it still available?\n\nThank you.`
    },
    gallery: {
      title: "Made Knives",
      subtitle:
        "Complete archive of knives crafted in my workshop since 2015. Click any piece to view full photos and technical specifications.",
      homeSubtitle:
        "Open the full gallery to browse and filter the complete archive.",
      backHome: "← Back to homepage",
      allCategories: "All",
      allSteels: "All steels",
      searchLabel: "Search",
      searchPlaceholder: "Search number, name, material…",
      steelLabel: "Steel",
      sortLabel: "Sort order",
      sortNewest: "Newest first",
      sortOldest: "Oldest first",
      reset: "Reset filters",
      empty: "No knives match the selected filters.",
      counter: (shown, total) => `Showing ${shown} of ${total}`,
      showAllKnives: "Show all knives",
      untitled: (label) => `Knife ${label}`
    },
    modal: {
      specsHeading: "Specifications",
      inquire: "Inquire about this knife",
      copyLink: "Copy link",
      copied: "Link copied",
      fullscreen: "Fullscreen",
      sold: "Sold",
      available: "Available",
      specs: {
        steel: "Steel",
        hardness_hrc: "Hardness",
        construction: "Construction",
        blade_finish: "Blade finish",
        grind: "Grind",
        blade_thickness_mm: "Blade thickness",
        overall_length_cm: "Overall length",
        blade_length_cm: "Blade length",
        weight_g: "Weight",
        handle: "Handle",
        hardware: "Hardware / Pins",
        sheath: "Sheath"
      }
    },
    detail: {
      backToGallery: "← Back to gallery",
      backToAvailable: "← Back to available knives",
      backToHome: "← Back to homepage",
      prevKnife: "← Newer knife",
      nextKnife: "Older knife →",
      dimOverall: "overall length",
      dimBlade: "blade",
      dimThickness: "thickness",
      moreKnives: "More knives from the workshop",
      notFoundTitle: "Knife not found",
      notFoundText: "The requested knife could not be found in the catalog or the link is incomplete.",
      openGallery: "Open gallery",
      goHome: "Homepage"
    },
    about: {
      title: "About",
      subtitle: "Hobby workshop, proven materials, and respect for the craft.",
      p1: "My name is Maroš Janovič and I have been making knives as a hobby alongside my day job since 2015. My very first knife was shaped at home by hand using nothing more than a file and sandpaper — and the craft has stayed with me ever since.",
      p2: "Over more than a decade, over a hundred knives have left my bench — mostly outdoor and bushcraft knives, along with puukkos, compact EDC blades, and camp kitchen knives. I work with proven steels such as Elmax, N690, D2, Sleipner, and RWL-34, natural and stabilized woods, G10, and leather sheaths.",
      p3: "Every knife is made individually with care for clean grinds, comfortable ergonomics, and dependable field performance. This site serves as an archive of my work and a showcase of pieces currently available.",
      pillar1: "One-of-a-kind knives since 2015",
      pillar2: "Proven tool and powder steels",
      pillar3: "Crafted individually, never mass-produced"
    },
    contact: {
      title: "Contact",
      subtitle:
        "If an available knife caught your interest or you have any questions, feel free to write directly by email or connect on social media.",
      writeMessage: "Send message",
      copyEmail: "Copy",
      emailCopied: "Copied"
    },
    inquiry: {
      title: "Knife Inquiry",
      generalTitle: "Send a Message",
      generalSubject: "Message from Janovic knives website",
      nameLabel: "Your name",
      namePlaceholder: "e.g. John Smith",
      emailLabel: "Your email",
      emailPlaceholder: "you@example.com",
      phoneLabel: "Phone",
      phonePlaceholder: "+421 900 000 000",
      optional: "(optional)",
      messageLabel: "Message",
      messagePlaceholder: "Write your question or message…",
      submit: "Send message",
      submitting: "Sending…",
      cancel: "Cancel",
      successTitle: "Message sent",
      successText:
        "Thank you for reaching out. Your message has been delivered to my email and I will get back to you soon.",
      closeBtn: "Close",
      directPrefix: "Or write directly to",
      errName: "Please enter your name.",
      errEmail: "Please enter a valid email address.",
      errMessage: "Please enter a short message.",
      errSend: "Could not submit the form online. You can send your message directly by email:",
      errNotConfigured:
        "Online form submission is awaiting activation key setup. You can send your message immediately by email:",
      openEmailClient: "Open in email client →"
    },
    footer: {
      backToTop: "Top ↑"
    },
    months: [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December"
    ]
  }
};
