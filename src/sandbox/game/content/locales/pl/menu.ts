import type { LocaleShape } from "@engine/i18n";
import type { EN_MENU } from "../en/menu";

export const PL_MENU: LocaleShape<typeof EN_MENU> = {
  newGame: "Nowa gra",
  quit: "Wyjdź",
  generating: "Generowanie mapy…",
  continue: "Kontynuuj",
  loadGame: "Wczytaj grę",
  loading: "Wczytywanie gry…",
  back: "Wróć",
  fallback: "Do folderu gry nie da się zapisać, zapisy trafiają do: {folder}",
  saves: {
    title: "Zapisy",
    games: "Rozgrywki",
    noSaves: "Brak zapisów",
    when: "Dzień {day}, {hour}:00",
    director: "Dyrektor bez nazwiska",
    broken: "Nieczytelny zapis",
    deleteSaveQuestion: "Usunąć ten zapis?",
    deleteSlotQuestion: "Usunąć całą rozgrywkę i wszystkie jej zapisy?",
    kinds: {
      manual: "Zapis",
      auto: "Autozapis",
      quick: "Szybki zapis",
      check: "Kontrola",
    },
  },
  game: {
    title: "Gra",
    resume: "Wróć do gry",
    save: "Zapisz",
    load: "Wczytaj",
    quit: "Wyjdź do menu",
    quitQuestion: "Wyjść do menu? Wszystko, co niezapisane, przepadnie.",
    quickLoadQuestion: "Wczytać ostatni szybki zapis? Wszystko, co niezapisane, przepadnie.",
  },
  saving: "Zapisywanie…",
  cantSave: "Teraz nie można zapisać gry",
  saveFailed: "Nie udało się zapisać gry",
  loadFailed: "Nie udało się wczytać zapisu",
  noQuickSave: "Nie ma jeszcze szybkiego zapisu",
};
