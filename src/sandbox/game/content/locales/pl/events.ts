import type { LocaleShape } from "@engine/i18n";
import type { EN_EVENTS } from "../en/events";

export const PL_EVENTS: LocaleShape<typeof EN_EVENTS> = {
  smelterTutorial: {
    title: "Mamy rudę żelaza!",
    lines: [
      "Rudę można przetopić na sztabki żelaza.",
      "Postaw Hutę w pustej grocie przy szybie i przetop ją na miejscu.",
    ],
  },
  tavernTutorial: {
    title: "Nowe podania!",
    lines: [
      "Nowi rekruci zostawili swoje podania w karczmie.",
      "Otwórz karczmę i zajrzyj do zakładki Podania.",
    ],
  },
  guildCollege: {
    title: "Kolegium Cechowe dotarło do naszej kopalni!",
    lines: [
      "Przy piwie w karczmie szepty z Wolnych Kopalń padły na podatny grunt — nasi górnicy przystąpili do Kolegium Cechowego, organizacji określającej, jak ich cech może pracować i jakie ma prawa.",
      "Od dziś domagają się rozsądnych godzin pracy, pełnego kufla po każdej szychcie i prawa do narzekania na Nadsztygara. Jeśli przesadzisz, mogą uznać, że Wspólnota Urobu im nie pasuje.",
      "Każdy krasnolud ma teraz morale od {min} do {max}. Każda godzina szychty, liczona od wystrzału, zabiera {work}; każda godzina w karczmie przywraca {tavern}.",
      "Poniżej {tiredBelow} krasnolud staje się Zmęczony i nie można go wezwać do pracy, dopóki jego morale nie wróci do {restedAt}. Przy 0 rzuca kilof i wraca do domu w środku szychty.",
      "Morale krasnoluda widać na jego karcie.",
    ],
  },
  questsTutorial: {
    title: "Nowy Dekret!",
    lines: [
      "Wielka Izba wydała nasz pierwszy główny dekret: Załóż obóz.",
      "Otwórz dziennik zadań (lub naciśnij [J]), żeby przeczytać pełny opis i nagrody, a potem przypnij go do HUD-u, by śledzić postępy podczas budowy.",
    ],
    openQuests: "Otwórz Zadania [J]",
    pinQuest: "Przypnij to zadanie do HUD-u",
  },
  palisadePlans: {
    title: "Plany z Wielkiej Izby: Palisada drewniana",
    lines: [
      "Wielka Izba przesłała plany inżynieryjne drewnianych palisad.",
      "Stawiaj je w kopalni, żeby odbijać i kierować lecące krasnoludy w stronę wybranych złóż albo utrzymać porządek w obozie. Prawy przycisk myszy podczas stawiania obraca palisadę.",
      "Palisadę znajdziesz w kategorii Inne w trybie budowy [Tab].",
    ],
  },
  shaftLeftovers: {
    title: "Resztki po wierceniu szybu!",
    lines: [
      "Podczas czyszczenia dna szybu załoga znalazła skrzynię zostawioną przez ekipę wiertniczą: 1 Flarę i 1 zapasowe Wiertło.",
      "Wystrzel Flarę ze stacji, żeby rozświetlić mgłę wojny i wypatrzyć dalekie złoża, albo wyślij Wiertło prosto przez litą skałę, żeby wybić tunel (bez zbierania surowców).",
      "Otwórz dowolną stację i zajrzyj do Przedmiotów, żeby je wypróbować!",
    ],
  },
  aghBarrierPrototype: {
    title: "Prototyp AGH: Magiczna bariera!",
    lines: [
      "Profesorowie z AGH złożyli pierwszy polowy prototyp Runicznej Magicznej Bariery i przesłali 1 ładunek do kopalni.",
      "Wystrzel ją ze stacji — siła naciągu ustala prędkość lotu, steruj [A]/[D] i naciśnij [Spację] (albo uderz w skałę), żeby rozwinąć kopułę.",
      "Krasnoludy mogą wlecieć do bariery z zewnątrz, ale w środku odbijają się od runicznej ściany, dopóki ta nie zgaśnie.",
    ],
  },
};
