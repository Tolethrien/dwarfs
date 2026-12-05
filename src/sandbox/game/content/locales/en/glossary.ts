export const EN_GLOSSARY = {
  categories: {
    mine: "Mine",
    crew: "Crew",
    structures: "Structures",
    items: "Items",
    recipes: "Recipes",
    world: "World",
  },
  subcategories: {
    blocks: "Blocks",
    resources: "Resources",
    biomes: "Biomes",
    classes: "Classes",
    traits: "Traits",
    buildings: "Buildings",
    constructs: "Constructs",
    equipment: "Station Items",
    smelter: "Smelter",
    kingdom: "Commonwealth",
    mission: "Our Mission",
  },
  facts: {
    baseDmg: "Base DMG: {value}",
    speed: "Speed: {value}",
    hiring: "Hiring: {value} L",
    wage: "Wage: {value} L/day",
    smelterBuilding: "Building: Smelter",
    input: "Input: {list}",
    time: "Time: {hours} h",
    output: "Output: {drop}",
  },
  entries: {
    dirt: {
      title: "Dirt",
      lore: "Loose, damp earth packed near the upper crust. Even the greenest intern breaks through it without breaking a sweat.",
      facts: ["HP: 3", "Yield: 0.2 kg Stone"],
    },
    sandstone: {
      title: "Sandstone",
      lore: "Warm, layered rock just beneath the topsoil. Crumbles easily enough for early crews and yields usable stone.",
      facts: ["HP: 4.5", "Yield: 0.75 kg Stone", "1.5% chance: 0.5 kg Coal or Iron ore"],
    },
    stone: {
      title: "Stone",
      lore: "The stubborn grey backbone of the mountain. Loud under the pick, reliable in mortar, endless in supply.",
      facts: ["HP: 6", "Yield: 0.75 kg Stone", "1.5% chance: 0.5 kg Coal or Iron ore"],
    },
    coal: {
      title: "Coal Vein",
      lore: "Black seams that smoulder in the lamp-light. Without coal, the smelters go cold and the whole camp stalls.",
      facts: ["HP: 6.5", "Yield: 0.5 kg Coal"],
    },
    iron: {
      title: "Iron Ore",
      lore: "Heavy, metallic veins prized by smiths and clerks alike. Tougher than plain rock — bring proper miners.",
      facts: ["HP: 7.2", "Yield: 0.5 kg Iron ore"],
    },
    obsidian: {
      title: "Obsidian",
      lore: "Volcanic glass cooled under immense pressure. Ordinary picks glance right off its surface with a dull spark. Only scarred obsidian yields to the Vaultmaster's prototype bombs.",
      facts: ["Indestructible", "Deflects every strike"],
    },
    resStone: {
      title: "Stone",
      lore: "Cut and hauled out by the tonne. Good for walls, mortar, and daily quotas shipped back to the Commonwealth.",
      facts: ["Mined from most rock types", "Can be shipped at Headquarters for beer"],
    },
    resCoal: {
      title: "Coal",
      lore: "Black fuel chipped straight out of deep seams. Keeps the Smelter burning day and night.",
      facts: ["Mined from Coal Veins", "Used as fuel in the Smelter"],
    },
    resIronOre: {
      title: "Iron Ore",
      lore: "Raw metallic chunks hauled up from iron veins. Heavy, rough, and useless until it meets a hot furnace.",
      facts: ["Mined from Iron Ore veins", "Smelted into Iron Bars"],
    },
    resIronBars: {
      title: "Iron Bars",
      lore: "Smelted from raw ore and cast into stamped ingots. The real measure of a productive outpost.",
      facts: ["Produced in the Smelter", "Used for upgrades and decrees"],
    },
    overgrown: {
      title: "Overgrown Grotto",
      lore: "Subterranean pockets where damp moss and pale roots cling to the stone far below the sun.",
      facts: ["Replaces plain rock with soft Moss (HP: 2)"],
    },
    frozen: {
      title: "Frozen Depths",
      lore: "Drafty caverns coated in ancient ice. Cold enough to freeze a tankard if a shift drags on.",
      facts: ["Replaces plain rock with Ice (HP: 4)"],
    },
    intern: {
      title: "Intern",
      lore: "Fresh off the surface lift with a cheap pick and big ambitions. Cheap to keep in beer, slow on hard ore.",
    },
    miner: {
      title: "Miner",
      lore: "Seasoned hands who know how to read a seam and keep their footing when the tunnel shakes.",
    },
    pyro: {
      title: "Pyro",
      lore: "Smells of saltpetre and singed beard. Every swing of his pick cracks the rock around it too, so stand well back.",
      extraFact: "Each strike also deals 3 DMG to adjacent blocks",
    },
    tired: {
      title: "Tired",
      lore: "Push a dwarf past his limits and he will simply sit down with an empty mug until morale returns.",
      facts: ["Triggers below 30 morale", "Clears at 60 morale in the Tavern"],
    },
    hq: {
      title: "Headquarters",
      lore: "The administrative heart of our outpost: desks, ledgers, and the sealed line to the Grand Chamber and the Grand Custodian.",
      facts: ["Handles upgrades and shipments"],
    },
    tavern: {
      title: "Tavern",
      lore: "Warm lanterns, full tankards, and a sturdy roof underground. Where our cousins rest between shifts and new applicants leave their papers.",
      facts: ["Restores morale", "Receives new applications daily at 12:00"],
    },
    palisade: {
      title: "Palisade",
      lore: "Timber beams wedged across a tunnel to redirect flying dwarfs and hold back unwanted guests.",
      facts: ["HP: 100", "Friendly bounces wear 1 HP regardless of DMG"],
    },
    flare: {
      title: "Flare",
      lore: "A sputtering crimson signal flare packed with magnesium and red saltpetre. Fired in a high arc straight through solid stone to scout what waits in the dark.",
      facts: [
        "Launched from Stations (full 360° aim)",
        "Flies in a gravity arc through ordinary rock and reveals fog of war",
        "Stops on Obsidian and burns briefly where it strikes",
      ],
    },
    driller: {
      title: "Driller",
      lore: "A clockwork iron boring head built for punching clean tunnels straight into deep rock. Leaves nothing standing in its path — and nothing left to haul back.",
      facts: [
        "Launched from Stations and Shaft Launchers",
        "Bores a straight tunnel for 6.75 s without collecting resources",
        "Stops on Obsidian, buildings, and locked rock",
      ],
    },
    magicBarrier: {
      title: "Magic Barrier",
      lore: "An experimental dwarven runic ward forged by the scholars of AGH. Steered into position by hand, it swells into a one-way dome that lets working dwarfs in and keeps them bouncing on the vein.",
      facts: [
        "Launched from Stations in Pilot mode (pull sets speed, A/D steers, Space deploys)",
        "Time locks to x1 while piloting",
        "One-way dome (radius 8 tiles, lasts 6 h): dwarfs enter from outside and bounce off the inside",
        "Blocked by Obsidian",
      ],
    },
    ironBars: {
      title: "Iron Bars",
      lore: "Raw iron ore roasted with coal until the slag separates and clean metal pours into ingot moulds.",
    },
    concrete: {
      title: "Concrete",
      lore: "Crushed mountain rock kilned into sturdy binding mix for reinforcing deep shafts and camp foundations.",
    },
    kingdom: {
      title: "The Commonwealth of Yield",
      lore: "Born from the ashes of the old feudal kingdom after a ruinous war with the elves. When the royal Vaultmaster and a senior general betrayed the king and opened the palace and vaults to the rebellion, the nobility fell — and the victors split in two. The Commonwealth of Yield, ruled by the Grand Chamber, guards equality through state control, while the Freeminers of the Free Mines fight for every dwarf to forge his own fate.",
    },
    mission: {
      title: "Our Mission",
      lore: "On paper, we are building a self-sustaining mining outpost in the far mountains to supply stone and ore for the Commonwealth of Yield. In truth, only the Overforeman knows the Grand Custodian's secret decree: descend beneath the scarred obsidian layers and recover the Relics of the First Thinker.",
    },
  },
} as const;
