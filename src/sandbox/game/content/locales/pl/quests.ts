import type { LocaleShape } from "@engine/i18n";
import type { EN_QUESTS } from "../en/quests";

export const PL_QUESTS: LocaleShape<typeof EN_QUESTS> = {
  categories: {
    main: "Główne",
    contract: "Kontrakty",
  },
  objectives: {
    deliver: "Dostarcz {amount} {resource}",
    mine: "Wykop {amount} {block}",
  },
  phase1Camp: {
    title: "Załóż obóz",
    description:
      "Wielka Izba oczekuje czegoś więcej niż dziury w skale, zanim wyda drugą bombę obsydianową na Wielki Mur. Postaw Hutę, żeby przetapiać rudę na metal, załóż Akademię AGH do szkolenia specjalistów i badań, i podnieś siedzibę na poziom 2. Dopiero gdy placówka stanie na własnych nogach, rozpoczniemy zejście w głąb.",
    objectives: {
      smelter: "Zbuduj Hutę",
      agh: "Zbuduj Akademię AGH",
      hq2: "Ulepsz siedzibę na poziom 2",
    },
    rewardNote: "Odblokowuje Fazę 2 — Głęboka Kopalnia",
    confirm: {
      title: "Rozpocznij Fazę 2 — Głęboka Kopalnia",
      question:
        "Ukończenie tego dekretu kończy Fazę 1 i otwiera Głęboką Kopalnię pod Wielkim Murem. Czy na pewno chcesz przejść dalej?",
      details: [
        "Kończą się codzienne przydziały piwa z Wielkiej Izby — nasza placówka musi utrzymać się sama.",
        "Odblokowuje Fazę 2: pogłębianie szybu, wyrzutnie szczelinowe, Browar i kamerę na całą mapę.",
      ],
      yes: "Rozpocznij Fazę 2",
      no: "Jeszcze nie",
    },
  },
};
