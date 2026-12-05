import type { LocaleShape } from "@engine/i18n";
import type { EN_CONTENT } from "../en/content";

export const PL_CONTENT: LocaleShape<typeof EN_CONTENT> = {
  resourceCategories: {
    materials: "Materiały",
    raw: "Surowe",
    consumables: "Użytkowe",
  },
  resources: {
    beer: "Piwo",
    stone: "Kamień",
    ironOre: "Ruda żelaza",
    coal: "Węgiel",
    boneMeal: "Mączka kostna",
    ironBars: "Sztabki żelaza",
    concrete: "Beton",
    wood: "Drewno",
    flare: "Flara",
    driller: "Wiertło",
    magicBarrier: "Magiczna bariera",
  },
  buildings: {
    tavern: "Karczma",
    market: "Targowisko",
    brewery: "Browar",
    smelter: "Huta",
    headquarters: "Siedziba",
    agh: "AGH",
  },
  buildCategories: {
    shafts: "Szyby",
    buildings: "Budynki",
    transport: "Transport",
    other: "Inne",
  },
  buildElements: {
    shaft20: "Szyb +20",
    shaft30: "Szyb +30",
    shaftLauncher: "Wyrzutnia szybowa",
    crackLauncher: "Wyrzutnia szczelinowa",
    tavern: "Karczma",
    brewery: "Browar",
    smelter: "Huta",
    market: "Targowisko",
    agh: "AGH",
    station: "Stacja",
    rail: "Tor",
    shaftJoint: "Przyłącze szybowe",
    palisade: "Palisada",
    oneWayPalisade: "Palisada jednokierunkowa",
    metalPalisade: "Palisada metalowa",
    oneWayMetalPalisade: "Metalowa jednokierunkowa",
    lockRock: "Zablokuj skałę",
  },
  requirements: {
    hqLevel: "Wymaga siedziby poziomu {level}",
    reachPhase: "Osiągnij: {phase}",
    completePhase1Camp: "Ukończ dekret Załóż obóz",
    stationPlan: "Zbadaj Stacje wydobywcze w AGH",
    palisadePlan: "Wymaga planów palisady z Wielkiej Izby",
    oneWayPalisadePlan: "Zbadaj Palisady jednokierunkowe w AGH",
    metalPalisadePlan: "Zbadaj Wzmocnioną palisadę w AGH",
    woodenPalisadePlans: "Wymaga planów palisady drewnianej",
  },
  phases: {
    phase1: "Faza 1 — Grota Obozowa",
    phase2: "Faza 2 — Głęboka Kopalnia",
  },
  mainTraits: {
    intern: {
      name: "Intern",
      description: "Ogarnia podstawy kopania. Ani szybki, ani przeszkolony, ale robotę zrobi.",
    },
    miner: {
      name: "Górnik",
      description: "Trzon większości kopalń: silny, pracowity i względnie trzeźwy.",
    },
    pyro: {
      name: "Pirotechnik",
      description:
        "Specjalista od wybuchów: posypuje skałę saletrą, więc każde uderzenie kilofa rani też sąsiednie bloki.",
    },
  },
  foreman: {
    name: "Sztygar",
    description: "Lot przebijający: rozbija bloki na początku wystrzału.",
  },
  traits: {
    tired: {
      name: "Zmęczony",
      description: "Morale spadło poniżej 30: nie pójdzie do pracy, dopóki nie wróci do 60.",
    },
  },
  gearSlots: {
    helmet: "Hełm",
    gloves: "Rękawice",
    tool: "Narzędzie",
    armor: "Zbroja",
  },
  baseGear: {
    deep: {
      name: "Sprzęt głębinowy",
      description:
        "Znaleziony przy szczątkach prakraśniaka głęboko w kopalni, zbadany i skopiowany przez najlepszych z AGH. Daje siłę zdolną skruszyć najtwardsze skamieniałości.",
    },
    universal: {
      name: "Sprzęt uniwersalny",
      description: "Standardowe wyposażenie każdego krasnoluda w kopalni. Tanie i proste, daje absolutne minimum.",
    },
    scout: {
      name: "Sprzęt zwiadowczy",
      description: "Zapewnia krasnoludom najlepszą zwrotność w nieprzyjaznych tunelach i jaskiniach kopalni.",
    },
    mining: {
      name: "Sprzęt górniczy",
      description: "Ciężki, wytrzymały rynsztunek do najtrudniejszych prac. Większa siła kosztem szybkości.",
    },
  },
  rarities: {
    common: "Zwykły",
    uncommon: "Niepospolity",
    rare: "Rzadki",
    epic: "Epicki",
    legendary: "Legendarny",
  },
  aghCategories: {
    roster: "Załoga",
    transport: "Transport",
    buildings: "Budynki",
  },
  aghUpgrades: {
    miner: {
      title: "Górnik",
      description: "Górnicy zaczynają pojawiać się wśród podań w karczmie.",
    },
    pyro: {
      title: "Pirotechnik",
      description: "Pirotechnicy zaczynają pojawiać się wśród podań w karczmie.",
    },
    miningGear1: "Sprzęt górniczy I",
    miningGear2: "Sprzęt górniczy II",
    miningGear3: "Sprzęt górniczy III",
    gearLevelDesc: "{name} poz. {level} ({stats})",
    railway: {
      title: "Stacje wydobywcze",
      description: "Odblokowuje boczne stacje wydobywcze w kategorii Transport.",
    },
    metalPalisade: {
      title: "Wzmocniona palisada",
      description: "Odblokowuje metalową palisadę (długość 6, wytrzymuje 500 uderzeń).",
    },
    oneWayPalisade: {
      title: "Palisady jednokierunkowe",
      description:
        "Odblokowuje jednokierunkową wersję każdej palisady: kulki przelatują zgodnie ze strzałką i odbijają się z drugiej strony.",
    },
  },
  recipes: {
    ironBars: "Sztabki żelaza",
    concrete: "Beton",
  },
};
