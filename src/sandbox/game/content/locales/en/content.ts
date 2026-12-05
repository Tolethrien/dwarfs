export const EN_CONTENT = {
  resourceCategories: {
    materials: "Materials",
    raw: "Raw",
    consumables: "Consumables",
  },
  resources: {
    beer: "Beer",
    stone: "Stone",
    ironOre: "Iron ore",
    coal: "Coal",
    boneMeal: "Bone meal",
    ironBars: "Iron bars",
    concrete: "Concrete",
    wood: "Wood",
    flare: "Flare",
    driller: "Driller",
    magicBarrier: "Magic barrier",
  },
  buildings: {
    tavern: "Tavern",
    market: "Market",
    brewery: "Brewery",
    smelter: "Smelter",
    headquarters: "Headquarters",
    agh: "AGH",
  },
  buildCategories: {
    shafts: "Shafts",
    buildings: "Buildings",
    transport: "Transport",
    other: "Other",
  },
  buildElements: {
    shaft20: "Shaft +20",
    shaft30: "Shaft +30",
    shaftLauncher: "Shaft launcher",
    crackLauncher: "Crack launcher",
    tavern: "Tavern",
    brewery: "Brewery",
    smelter: "Smelter",
    market: "Market",
    agh: "AGH",
    station: "Station",
    rail: "Rail",
    shaftJoint: "Shaft joint",
    palisade: "Palisade",
    oneWayPalisade: "One-way palisade",
    metalPalisade: "Metal palisade",
    oneWayMetalPalisade: "One-way metal palisade",
    lockRock: "Lock rock",
  },
  requirements: {
    hqLevel: "Needs headquarters level {level}",
    reachPhase: "Reach {phase}",
    completePhase1Camp: "Complete Establish the Camp",
    stationPlan: "Research Mining Stations in AGH",
    palisadePlan: "Needs palisade plans from the Grand Chamber",
    oneWayPalisadePlan: "Research One-Way Palisades in AGH",
    metalPalisadePlan: "Research Reinforced Palisade in AGH",
    woodenPalisadePlans: "Requires wooden palisade plans",
  },
  phases: {
    phase1: "Phase 1 — Camp Grotto",
    phase2: "Phase 2 — Deep Mine",
  },
  mainTraits: {
    intern: {
      name: "Intern",
      description: "Covers the basics of digging. Neither fast nor trained, but gets the job done.",
    },
    miner: {
      name: "Miner",
      description: "The backbone of most mines: strong, diligent and fairly sober.",
    },
    pyro: {
      name: "Pyro",
      description:
        "A blasting specialist: sprinkles saltpetre around the rock, so every pick strike also hurts the blocks next to it.",
    },
  },
  foreman: {
    name: "Foreman",
    description: "Piercing flight: breaks through blocks at the start of the shot.",
  },
  traits: {
    tired: {
      name: "Tired",
      description: "Morale fell below 30: won't go to work until it's back to 60.",
    },
  },
  gearSlots: {
    helmet: "Helmet",
    gloves: "Gloves",
    tool: "Tool",
    armor: "Armor",
  },
  baseGear: {
    deep: {
      name: "Deep Gear",
      description:
        "Found by the remains of a proto-dwarf deep in the mine, studied by AGH's finest and copied. It puts force behind every blow, enough to break through the hardest fossils.",
    },
    universal: {
      name: "Universal Gear",
      description: "The standard issue of every dwarf in the mine. Cheap and low quality, it gives the bare minimum.",
    },
    scout: {
      name: "Scout Gear",
      description: "Gives dwarfs the best footing in the hostile tunnels and caves of the mine.",
    },
    mining: {
      name: "Mining Gear",
      description: "Tough, heavy kit for the hardest jobs. More strength at the cost of speed.",
    },
  },
  rarities: {
    common: "Common",
    uncommon: "Uncommon",
    rare: "Rare",
    epic: "Epic",
    legendary: "Legendary",
  },
  aghCategories: {
    roster: "Roster",
    transport: "Transport",
    buildings: "Buildings",
  },
  aghUpgrades: {
    miner: {
      title: "Miner",
      description: "Miners start showing up among the tavern's applications.",
    },
    pyro: {
      title: "Pyro",
      description: "Pyros start showing up among the tavern's applications.",
    },
    miningGear1: "Mining Gear I",
    miningGear2: "Mining Gear II",
    miningGear3: "Mining Gear III",
    gearLevelDesc: "{name} Lv.{level} ({stats})",
    railway: {
      title: "Mining Stations",
      description: "Unlocks side mining stations in the Transport build category.",
    },
    metalPalisade: {
      title: "Reinforced Palisade",
      description: "Unlocks the metal palisade (length 6, withstands 500 hits).",
    },
    oneWayPalisade: {
      title: "One-Way Palisades",
      description:
        "Unlocks a one-way version of each palisade: balls pass in the arrow direction and bounce back from the other side.",
    },
  },
  recipes: {
    ironBars: "Iron bars",
    concrete: "Concrete",
  },
} as const;
