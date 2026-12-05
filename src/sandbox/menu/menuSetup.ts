import Pragma from "@pragma/pragma";
import MainMenu from "./systems/mainMenu";
import type { SaveRef } from "../game/save/saveGame";

const MENU_SCENE = "menu";

export function openMenu(newGame: (seed: number) => void, loadGame: (save: SaveRef) => void) {
  Pragma.addScene(MENU_SCENE).addSystem(MainMenu, newGame, loadGame);
}

export function closeMenu() {
  Pragma.deleteScene(MENU_SCENE);
}
