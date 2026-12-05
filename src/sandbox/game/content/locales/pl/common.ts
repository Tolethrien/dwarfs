import type { LocaleShape } from "@engine/i18n";
import type { EN_COMMON } from "../en/common";

export const PL_COMMON: LocaleShape<typeof EN_COMMON> = {
  buttons: {
    ok: "OK",
    yes: "Tak",
    no: "Nie",
    gotIt: "Jasne",
    skip: "Pomiń",
    close: "Zamknij",
    cancel: "Anuluj",
    confirm: "Potwierdź",
    clear: "Wyczyść",
    build: "Buduj",
    remove: "Usuń",
    order: "Zamów",
    shoot: "Strzel",
    recall: "Odwołaj",
    hire: "Zatrudnij",
    dismiss: "Zwolnij",
    upgrade: "Ulepsz",
    sell: "Sprzedaj",
    buy: "Kup",
    claim: "Odbierz",
  },
  labels: {
    objectives: "Cele",
    areYouSure: "Czy na pewno?",
    none: "Brak",
    free: "Darmowe",
    locked: "Zablokowane",
    cost: "Koszt",
    day: "Dzień",
  },
};
