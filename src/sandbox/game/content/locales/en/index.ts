import { EN_BUILDINGS } from "./buildings";
import { EN_COMMON } from "./common";
import { EN_CONTENT } from "./content";
import { EN_EVENTS } from "./events";
import { EN_GLOSSARY } from "./glossary";
import { EN_INTRO } from "./intro";
import { EN_MENU } from "./menu";
import { EN_QUESTS } from "./quests";
import { EN_UI } from "./ui";

export const EN = {
  common: EN_COMMON,
  menu: EN_MENU,
  intro: EN_INTRO,
  quests: EN_QUESTS,
  events: EN_EVENTS,
  content: EN_CONTENT,
  buildings: EN_BUILDINGS,
  ui: EN_UI,
  glossary: EN_GLOSSARY,
} as const;
