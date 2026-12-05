export const EN_EVENTS = {
  smelterTutorial: {
    title: "We've got iron ore!",
    lines: [
      "Ore can be smelted into iron bars.",
      "Build a smelter in the empty cave by the shaft and smelt it there.",
    ],
  },
  tavernTutorial: {
    title: "New applications!",
    lines: [
      "New recruits have left their applications in the tavern.",
      "Open the tavern and check the Applications tab.",
    ],
  },
  guildCollege: {
    title: "The Guild College has reached our mine!",
    lines: [
      "Over beer in the tavern, whispers from the Free Mines have taken root — our miners have sworn into the Guild College, an organization setting rules on how their craft may work and what rights they hold.",
      "From today they demand sensible working hours, a full tankard after every shift, and the right to grumble at the Overforeman. Push them too hard, and they may decide our Commonwealth of Yield isn't for them.",
      "Every dwarf now has morale, from {min} to {max}. Each hour of a shift, counted from the shot, takes {work}; each hour in the tavern gives back {tavern}.",
      "Below {tiredBelow} a dwarf becomes Tired and can't be called to work until its morale is back to {restedAt}. At 0 it drops its pick and goes home in the middle of the shift.",
      "You can see a dwarf's morale on its card.",
    ],
  },
  questsTutorial: {
    title: "New Decree!",
    lines: [
      "The Grand Chamber has issued our first main decree: Establish the Camp.",
      "Open the Quests journal (or press [J]) to read the full brief and rewards, then pin it to your HUD to track our progress as we build.",
    ],
    openQuests: "Open Quests [J]",
    pinQuest: "Pin this quest to your HUD",
  },
  palisadePlans: {
    title: "Blueprints from the Grand Chamber: Wooden Palisade",
    lines: [
      "The Grand Chamber has forwarded engineering plans for wooden palisades.",
      "Place them in the mine to deflect and steer flying dwarfs toward chosen veins or keep our camp tidy. Right-click while placing to rotate.",
      "You'll find the Palisade under Other in Build Mode [Tab].",
    ],
  },
  shaftLeftovers: {
    title: "Leftovers from Shaft Drilling!",
    lines: [
      "While clearing the bottom of the shaft, our crew found a crate left behind by the drilling team: 1 Flare and 1 spare Driller.",
      "Launch the Flare from a station to light up the fog of war and scout distant veins, or send the Driller straight through solid rock to bore a tunnel (no resources collected).",
      "Open any station and look under Items to try them out!",
    ],
  },
  aghBarrierPrototype: {
    title: "AGH Prototype: Magic Barrier!",
    lines: [
      "The professors at AGH have assembled their first field-test prototype of a Runic Magic Barrier and sent 1 charge down to the mine.",
      "Launch it from a station — pull strength sets flight speed, steer with [A]/[D], and press [Space] (or hit rock) to deploy the dome.",
      "Dwarfs can fly into the barrier from outside, but once inside they bounce off the runic wall until it burns away.",
    ],
  },
} as const;
