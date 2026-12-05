import type { LocaleBundleShape } from "@engine/i18n";
import type { EN } from "../en";
import { PL_BUILDINGS } from "./buildings";
import { PL_COMMON } from "./common";
import { PL_CONTENT } from "./content";
import { PL_EVENTS } from "./events";
import { PL_GLOSSARY } from "./glossary";
import { PL_INTRO } from "./intro";
import { PL_MENU } from "./menu";
import { PL_QUESTS } from "./quests";
import { PL_UI } from "./ui";

export const PL: LocaleBundleShape<typeof EN> = {
  common: PL_COMMON,
  menu: PL_MENU,
  intro: PL_INTRO,
  quests: PL_QUESTS,
  events: PL_EVENTS,
  content: PL_CONTENT,
  buildings: PL_BUILDINGS,
  ui: PL_UI,
  glossary: PL_GLOSSARY,
};
