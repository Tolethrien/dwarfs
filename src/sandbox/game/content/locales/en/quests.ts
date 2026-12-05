export const EN_QUESTS = {
  categories: {
    main: "Main",
    contract: "Contracts",
  },
  objectives: {
    deliver: "Deliver {amount} {resource}",
    mine: "Mine {amount} {block}",
  },
  phase1Camp: {
    title: "Establish the Camp",
    description:
      "The Grand Chamber expects more than a hole in the rock before releasing the second obsidian bomb for the Great Wall. Build a Smelter to turn raw ore into usable metal, found an AGH Academy to train specialists and advance research, and raise your Headquarters to level 2. Only once this outpost can stand on its own will the deep descent begin.",
    objectives: {
      smelter: "Build a Smelter",
      agh: "Build the AGH Academy",
      hq2: "Upgrade Headquarters to level 2",
    },
    rewardNote: "Unlocks Phase 2 — Deep Mine",
    confirm: {
      title: "Begin Phase 2 — Deep Mine",
      question:
        "Completing this decree ends Phase 1 and opens the Deep Mine below the Great Wall. Are you sure you want to proceed?",
      details: [
        "Daily Grand Chamber beer rations will end — our outpost will have to fund itself.",
        "Unlocks Phase 2: deeper shaft segments, Crack Launchers, Brewery, and full mine camera.",
      ],
      yes: "Start Phase 2",
      no: "Not yet",
    },
  },
} as const;
