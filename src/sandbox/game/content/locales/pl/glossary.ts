import type { LocaleShape } from "@engine/i18n";
import type { EN_GLOSSARY } from "../en/glossary";

export const PL_GLOSSARY: LocaleShape<typeof EN_GLOSSARY> = {
  categories: {
    mine: "Kopalnia",
    crew: "Załoga",
    structures: "Budowle",
    items: "Przedmioty",
    recipes: "Receptury",
    world: "Świat",
  },
  subcategories: {
    blocks: "Bloki",
    resources: "Surowce",
    biomes: "Biomy",
    classes: "Klasy",
    traits: "Cechy",
    buildings: "Budynki",
    constructs: "Konstrukcje",
    equipment: "Przedmioty stacji",
    smelter: "Huta",
    kingdom: "Wspólnota",
    mission: "Nasza misja",
  },
  facts: {
    baseDmg: "Bazowa siła: {value}",
    speed: "Szybkość: {value}",
    hiring: "Zatrudnienie: {value} L",
    wage: "Dniówka: {value} L/dz.",
    smelterBuilding: "Budynek: Huta",
    input: "Wejście: {list}",
    time: "Czas: {hours} h",
    output: "Wyjście: {drop}",
  },
  entries: {
    dirt: {
      title: "Ziemia",
      lore: "Luźna, wilgotna ziemia tuż pod powierzchnią. Nawet najmłodszy intern przebija się przez nią bez zadyszki.",
      facts: ["Wytrzymałość: 3", "Urobek: 0.2 kg Kamienia"],
    },
    sandstone: {
      title: "Piaskowiec",
      lore: "Ciepła, warstwowa skała tuż pod wierzchnią ziemią. Kruszy się dość łatwo dla pierwszych ekip i daje przyzwoity kamień.",
      facts: ["Wytrzymałość: 4.5", "Urobek: 0.75 kg Kamienia", "1.5% szansy: 0.5 kg Węgla lub Rudy żelaza"],
    },
    stone: {
      title: "Kamień",
      lore: "Upór i szary kręgosłup góry. Głośny pod kilofem, pewny w zaprawie, niewyczerpany w złożach.",
      facts: ["Wytrzymałość: 6", "Urobek: 0.75 kg Kamienia", "1.5% szansy: 0.5 kg Węgla lub Rudy żelaza"],
    },
    coal: {
      title: "Złoże węgla",
      lore: "Czarne żyły tlące się w świetle lamp. Bez węgla huty stygną, a cały obóz staje w miejscu.",
      facts: ["Wytrzymałość: 6.5", "Urobek: 0.5 kg Węgla"],
    },
    iron: {
      title: "Ruda żelaza",
      lore: "Ciężkie, metaliczne żyły cenione równie mocno przez kowali, co przez urzędników. Twardsze od zwykłej skały — tu trzeba porządnych górników.",
      facts: ["Wytrzymałość: 7.2", "Urobek: 0.5 kg Rudy żelaza"],
    },
    obsidian: {
      title: "Obsydian",
      lore: "Wulkaniczne szkło zastygłe pod ogromnym ciśnieniem. Zwykłe kilofy odbijają się od niego z głuchą iskrą. Tylko obsydian ze szramami ustępuje przed prototypowymi bombami Skarbmistrza.",
      facts: ["Niezniszczalny", "Odbija każde uderzenie"],
    },
    resStone: {
      title: "Kamień",
      lore: "Rąbany i wyciągany tonami. Dobry na mury, zaprawę i codzienne dostawy wysyłane do Wspólnoty.",
      facts: ["Wydobywany z większości skał", "Można wysyłać z Siedziby za piwo"],
    },
    resCoal: {
      title: "Węgiel",
      lore: "Czarne paliwo odłupywane prosto z głębokich żył. Utrzymuje ogień w Hucie dzień i noc.",
      facts: ["Wydobywany ze złóż węgla", "Używany jako paliwo w Hucie"],
    },
    resIronOre: {
      title: "Ruda żelaza",
      lore: "Surowe metaliczne bryły z żelaznych żył. Ciężkie, chropowate i bezużyteczne, dopóki nie trafią do gorącego pieca.",
      facts: ["Wydobywana ze złóż rudy żelaza", "Przetapiana na sztabki żelaza"],
    },
    resIronBars: {
      title: "Sztabki żelaza",
      lore: "Przetopione z surowej rudy i odlane w stemplowane sztaby. Prawdziwa miara prężnej placówki.",
      facts: ["Wytwarzane w Hucie", "Używane do ulepszeń i dekretów"],
    },
    overgrown: {
      title: "Zarośnięta Grota",
      lore: "Podziemne kieszenie, gdzie wilgotny mech i blade korzenie czepiają się kamienia głęboko pod słońcem.",
      facts: ["Zastępuje zwykłą skałę miękkim Mchem (HP: 2)"],
    },
    frozen: {
      title: "Zamarznięte Głębiny",
      lore: "Przewiewne jaskinie skute prastarym lodem. Tak zimne, że kufel potrafi zamarznąć podczas dłuższej szychty.",
      facts: ["Zastępuje zwykłą skałę Lodem (HP: 4)"],
    },
    intern: {
      title: "Intern",
      lore: "Świeżo po zjeździe z powierzchni z tanim kilofem i wielkimi ambicjami. Tani w piwie, wolny na twardej rudzie.",
    },
    miner: {
      title: "Górnik",
      lore: "Doświadczeni wyjadacze, którzy umieją czytać żyły i trzymać równowagę, gdy tunel drży.",
    },
    pyro: {
      title: "Pirotechnik",
      lore: "Pachnie saletrą i przypaloną brodą. Każde machnięcie jego kilofa pęka też okoliczną skałę, więc lepiej stać z daleka.",
      extraFact: "Każde uderzenie zadaje też 3 obrażeń sąsiednim blokom",
    },
    tired: {
      title: "Zmęczony",
      lore: "Przeciągnij krasnoluda ponad jego siły, a po prostu usiądzie z pustym kuflem, aż wróci mu morale.",
      facts: ["Włącza się poniżej 30 morale", "Znika przy 60 morale w Karczmie"],
    },
    hq: {
      title: "Siedziba",
      lore: "Administracyjne serce naszej placówki: biurka, księgi i zapieczętowana linia do Wielkiej Izby oraz Wielkiego Kustosza.",
      facts: ["Obsługuje ulepszenia i dostawy"],
    },
    tavern: {
      title: "Karczma",
      lore: "Ciepłe latarnie, pełne kufle i solidny dach pod ziemią. Tutaj nasi kuzyni odpoczywają między szychtami, a nowi kandydaci zostawiają podania.",
      facts: ["Odnawia morale", "Przyjmuje nowe podania codziennie o 12:00"],
    },
    palisade: {
      title: "Palisada",
      lore: "Drewniane bale wbite w poprzek tunelu, by kierować lecące krasnoludy i powstrzymywać nieproszonych gości.",
      facts: ["Wytrzymałość: 100", "Przyjazne odbicia zużywają 1 HP niezależnie od siły"],
    },
    flare: {
      title: "Flara",
      lore: "Skwiercząca szkarłatna flara sygnałowa napakowana magnezem i czerwoną saletrą. Wystrzeliwana łukiem prosto przez litą skałę, by wypatrzyć, co czeka w ciemności.",
      facts: [
        "Wystrzeliwana ze stacji (pełny obrót 360°)",
        "Leci łukiem grawitacyjnym przez zwykłą skałę i odsłania mgłę wojny",
        "Zatrzymuje się na Obsydianie i przez chwilę płonie w miejscu trafienia",
      ],
    },
    driller: {
      title: "Wiertło",
      lore: "Mechaniczna żelazna głowica wiertnicza stworzona do wybijania prostych tuneli w głębokiej skale. Nie zostawia nic na swojej drodze — ani niczego do wywiezienia.",
      facts: [
        "Wystrzeliwane ze stacji i wyrzutni szybowych",
        "Drąży prosty tunel przez 6.75 s bez zbierania surowców",
        "Zatrzymuje się na Obsydianie, budynkach i zablokowanej skale",
      ],
    },
    magicBarrier: {
      title: "Magiczna bariera",
      lore: "Eksperymentalna runiczna tarcza wykuta przez uczonych z AGH. Naprowadzana ręcznie na miejsce, rozrasta się w jednokierunkową kopułę, która wpuszcza pracujące krasnoludy i odbija je z powrotem na złoże.",
      facts: [
        "Wystrzeliwana ze stacji w trybie pilotażu (naciąg = prędkość, A/D steruje, Spacja rozwija)",
        "Podczas pilotażu czas zwalnia do x1",
        "Jednokierunkowa kopuła (promień 8 kafli, trwa 6 h): krasnoludy wlatują z zewnątrz i odbijają się od środka",
        "Zatrzymuje ją Obsydian",
      ],
    },
    ironBars: {
      title: "Sztabki żelaza",
      lore: "Surowa ruda żelaza prażona z węglem, aż żużel się oddzieli i czysty metal spłynie do form.",
    },
    concrete: {
      title: "Beton",
      lore: "Kruszona górska skała wypalana na solidną zaprawę do wzmacniania głębokich szybów i fundamentów obozu.",
    },
    kingdom: {
      title: "Wspólnota Urobu",
      lore: "Zrodzona z popiołów starego królestwa po wyniszczającej wojnie z elfami. Gdy królewski Skarbmistrz i wysoko postawiony generał zdradzili króla, wpuszczając buntowników do pałacu i skarbca, szlachta upadła — a zwycięzcy podzielili się na dwa obozy. Wspólnota Urobu pod rządami Wielkiej Izby strzeże równości twardą ręką państwa, podczas gdy Wolnościowcy z Wolnych Kopalń walczą o to, by każdy krasnolud sam był kowalem własnego losu.",
    },
    mission: {
      title: "Nasza misja",
      lore: "Na papierze budujemy samowystarczalną placówkę wydobywczą w dalekich górach, dostarczającą kamień i rudę dla Wspólnoty Urobu. Naprawdę tylko Nadsztygar zna tajny dekret Wielkiego Kustosza: zejść poniżej warstw popękanego obsydianu i odnaleźć Relikwie Pierwszego Myśliciela.",
    },
  },
};
