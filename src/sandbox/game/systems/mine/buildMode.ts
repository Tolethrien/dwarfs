import PragmaSystem from "@pragma/system";
import InputManager from "@engine/inputManager";
import Time, { type TimeWarp } from "@engine/time";
import { Camera } from "@engine/camera/camera";
import { Draw } from "@aurora/urp/draw/draw";
import Navi from "@navi/navi";
import AxiomMath from "@axiom/math";
import type { BuildContext, BuildRule, BuildTool, OutlineLook, Refusal } from "../../build/build";
import { mineRemoveTool } from "../../build/blueprints";
import { BUILD_LOOK } from "../../build/look";
import type BuildSpace from "../../build/space";
import {
  BUILD_CATEGORIES,
  BUILD_ELEMENTS,
  BuildCategoryID,
  BuildElementID,
  categoriesOf,
  type BuildLayer,
} from "../../content/build";
import { FlowID, formatAmount, RESOURCES, type ResourceCost } from "../../content/resources";
import { t } from "../../content/locales";
import { SORT_ORDER } from "../../content/render";
import { SURFACE } from "../../content/surface";
import { UI_THEME } from "../../content/ui";
import { campZoneEdges, type CampEdge } from "../../world/campZone";
import type { Stock } from "../../components/common/storage";
import { BUILD_SPACE, CAMP_STORE } from "../../sceneData";
import { closeAllWindows, type UIWindow } from "../../ui/elements/window";
import { confirm } from "../../ui/elements/confirm";
import { row } from "../../ui/elements/row";
import { text } from "../../ui/elements/text";
import { cost, costEntries } from "../../ui/elements/cost";
import { popAt } from "../../ui/elements/pop";
import BuildMenu from "../../ui/build/menu";
import Conditions from "../core/conditions";
import GameEvents from "../core/gameEvents";
import GameMode from "../core/gameMode";
import Discovery from "../world/discovery";
import MapView from "../world/mapView";
import Terrain from "../world/terrain";
import Buildings from "./buildings";
import Rails from "./rails";
import Stations from "./stations";

const BUILD = {
  slowdown: 0.25,
  blend: 0.3,
  focus: { share: 0.8, seconds: 0.6 },
};

export interface BuildRestriction {
  readonly allow?: readonly BuildElementID[];
  readonly element?: BuildElementID;
  readonly rule?: BuildRule;
}

export default class BuildMode extends PragmaSystem {
  public layer: BuildLayer = "main";
  public category: BuildCategoryID | undefined = categoriesOf("main")[0];
  public selected: BuildElementID | undefined;
  public removing = false;
  public lockedShown = false;
  private readonly restrictions = new Set<BuildRestriction>();
  private readonly remover: BuildTool = mineRemoveTool();
  private campEdges: CampEdge[] = [];
  private warp: TimeWarp | undefined;
  private savedSpeed: number | undefined;
  private dialog: UIWindow | undefined;
  declare private menu: BuildMenu;
  declare private buildings: Buildings;
  declare private rails: Rails;
  declare private stations: Stations;
  declare private discovery: Discovery;
  declare private mapView: MapView;
  declare private terrain: Terrain;
  declare private space: BuildSpace;
  declare private store: Stock;
  declare private conditions: Conditions;
  declare private gameMode: GameMode;
  declare private ctx: BuildContext;

  awake(): void {
    this.buildings = this.scene.getSystem(Buildings);
    this.rails = this.scene.getSystem(Rails);
    this.stations = this.scene.getSystem(Stations);
    this.discovery = this.scene.getSystem(Discovery);
    this.mapView = this.scene.getSystem(MapView);
    this.terrain = this.scene.getSystem(Terrain);
    this.space = this.scene.sharedData.require(BUILD_SPACE);
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.conditions = this.scene.getSystem(Conditions);
    this.gameMode = this.scene.getSystem(GameMode);
    this.ctx = this.createContext();
    this.menu = new BuildMenu(this, (price) => this.store.missing(price));
    const events = this.scene.getSystem(GameEvents);
    this.connect(events.resources.changed, () => {
      if (this.on) this.menu.showSelected();
    });
    const refreshMenu = () => {
      if (!this.on) return;
      this.menu.showCategories();
      this.menu.showElements();
    };
    this.connect(events.player.unlocked, refreshMenu);
    this.connect(events.phase.changed, refreshMenu);
    this.connect(events.headquarters.upgraded, refreshMenu);
  }

  start(): void {
    this.campEdges = campZoneEdges(this.terrain.world);
  }

  update(): void {
    const wasAsking = this.asking;
    if (this.on) {
      this.menu.update();
      this.dialog?.update();
      if (!wasAsking) this.activeTool?.update(this.ctx);
    }
    if (InputManager.onActionPressed("cancelBuild") && !wasAsking && !this.asking) {
      if (this.removing) this.toggleRemoving();
      else if (this.selected !== undefined) this.pick(undefined);
      else this.leave();
    } else if (InputManager.onActionPressed("toggleBuild")) {
      if (this.on) this.leave();
      else this.enter();
    }
  }

  render(): void {
    this.drawLocked();
    this.drawCampZone();
    if (!this.on) return;
    for (const reserve of this.space.reserves())
      this.drawBox(reserve, BUILD_LOOK.reserve.built, BUILD_LOOK.reserve.width);
    this.activeTool?.render(this.ctx);
  }

  private drawCampZone() {
    const wave = this.mapView.blueprintWave;
    if (!wave) return;
    const world = this.terrain.world;
    const tile = this.terrain.tile;
    const thickness = BUILD_LOOK.zone.width * tile * 2;
    const view = Camera.getViewBounds;
    const minX = Math.floor(view.min.x / tile) - 1;
    const maxX = Math.ceil(view.max.x / tile) + 1;
    const minY = Math.floor(view.min.y / tile) - 1;
    const maxY = Math.ceil(view.max.y / tile) + 1;
    const baseEdge = BUILD_LOOK.zone.edge;
    for (const edge of this.campEdges) {
      const gx = edge.gx;
      const gy = edge.gy;
      if (gx < minX || gx > maxX || gy < minY || gy > maxY) continue;
      if (this.discovery.fogShown && !world.isTileDiscovered(gx, gy)) continue;
      const distance = Math.hypot(gx - wave.center.x, gy - wave.center.y);
      if (distance > wave.radius) continue;
      const alpha = AxiomMath.clamp((wave.radius - distance) / wave.edge, 0, 1);
      const edgeColor =
        alpha >= 1 ? baseEdge : ([baseEdge[0], baseEdge[1], baseEdge[2], Math.round(baseEdge[3] * alpha)] as RGBA);
      if (edge.side === "top") {
        Draw.rect({
          position: { x: gx * tile, y: gy * tile - thickness / 2, z: SORT_ORDER.effects },
          size: { width: tile, height: thickness },
          color: edgeColor,
        });
      } else if (edge.side === "bottom") {
        Draw.rect({
          position: { x: gx * tile, y: (gy + 1) * tile - thickness / 2, z: SORT_ORDER.effects },
          size: { width: tile, height: thickness },
          color: edgeColor,
        });
      } else if (edge.side === "left") {
        Draw.rect({
          position: { x: gx * tile - thickness / 2, y: gy * tile, z: SORT_ORDER.effects },
          size: { width: thickness, height: tile },
          color: edgeColor,
        });
      } else {
        Draw.rect({
          position: { x: (gx + 1) * tile - thickness / 2, y: gy * tile, z: SORT_ORDER.effects },
          size: { width: thickness, height: tile },
          color: edgeColor,
        });
      }
    }
  }

  private drawLocked() {
    if (!this.on && !this.lockedShown) return;
    const world = this.terrain.world;
    if (world.locked.size === 0) return;
    const width = world.mapInTiles.width;
    const tile = this.terrain.tile;
    const view = Camera.getViewBounds;
    const minX = Math.floor(view.min.x / tile) - 1;
    const maxX = Math.ceil(view.max.x / tile) + 1;
    const minY = Math.floor(view.min.y / tile) - 1;
    const maxY = Math.ceil(view.max.y / tile) + 1;
    const look = this.on ? BUILD_LOOK.locked.build : BUILD_LOOK.locked.play;
    for (const index of world.locked) {
      const gx = index % width;
      const gy = Math.floor(index / width);
      if (gx < minX || gx > maxX || gy < minY || gy > maxY) continue;
      this.drawBox({ x: gx, y: gy, w: 1, h: 1 }, look, BUILD_LOOK.locked.width);
    }
  }

  public pickLayer(layer: BuildLayer) {
    this.layer = layer;
    const first = categoriesOf(layer).find((category) => !this.isCategoryLocked(category));
    this.pickCategory(first);
  }

  public pickCategory(category: BuildCategoryID | undefined) {
    if (category !== undefined && this.isCategoryLocked(category)) return;
    if (category !== this.category) this.pick(undefined);
    this.category = category;
  }

  public toggleRemoving() {
    const removing = !this.removing;
    this.pick(undefined);
    this.removing = removing;
    this.menu.showSelected();
  }

  public pick(element: BuildElementID | undefined) {
    this.activeTool?.cancel?.();
    if (element !== undefined) this.removing = false;
    this.selected = element;
    if (element !== undefined) {
      const tool = BUILD_ELEMENTS[element].tool;
      if (tool.onPick && !tool.onPick(this.ctx)) this.selected = undefined;
    }
    this.menu.showSelected();
  }

  public isCategoryLocked(category: BuildCategoryID) {
    return this.missingForCategory(category).length > 0;
  }

  public missingForCategory(category: BuildCategoryID) {
    const requires = BUILD_CATEGORIES[category].requires;
    return requires ? this.conditions.missing(requires) : [];
  }

  public restrict(restriction: BuildRestriction) {
    this.restrictions.add(restriction);
    if (this.on) this.menu.showElements();
    let active = true;
    return {
      release: () => {
        if (!active) return;
        active = false;
        this.restrictions.delete(restriction);
        if (this.on) this.menu.showElements();
      },
    };
  }

  public isLocked(element: BuildElementID) {
    for (const restriction of this.restrictions) {
      if (restriction.allow !== undefined && !restriction.allow.includes(element)) return true;
    }
    return this.missingFor(element).length > 0;
  }

  public missingFor(element: BuildElementID) {
    const requires = BUILD_ELEMENTS[element].requires;
    return requires ? this.conditions.missing(requires) : [];
  }

  public costOf(element: BuildElementID): ResourceCost {
    return BUILD_ELEMENTS[element].cost;
  }

  public leave() {
    if (this.on) this.gameMode.set("game");
  }

  private get activeTool(): BuildTool | undefined {
    if (this.removing) return this.remover;
    if (this.selected !== undefined) return BUILD_ELEMENTS[this.selected].tool;
    return undefined;
  }

  private get on() {
    return this.gameMode.is("build");
  }

  private get asking() {
    return this.dialog?.isOpen === true;
  }

  private enter() {
    closeAllWindows();
    this.gameMode.set("build", () => this.cleanup());
    this.savedSpeed = Time.getTimeSpeed();
    if (this.savedSpeed !== 1) Time.setTimeSpeed(1);
    this.warp = Time.warp(BUILD.slowdown, { blend: BUILD.blend });
    this.mapView.showBlueprint();
    this.pick(undefined);
    this.menu.show();
  }

  private cleanup() {
    this.activeTool?.cancel?.();
    this.warp?.release();
    this.warp = undefined;
    if (this.savedSpeed !== undefined) {
      Time.setTimeSpeed(this.savedSpeed);
      this.savedSpeed = undefined;
    }
    this.mapView.hideBlueprint();
    this.dialog?.close();
    this.dialog = undefined;
    this.selected = undefined;
    this.removing = false;
    this.stopCoroutine("glide");
    this.menu.hide();
  }

  // telemetry: what a build paid for, for the session recording
  private get selectedName() {
    return this.selected === undefined ? "" : BuildElementID[this.selected];
  }

  private createContext(): BuildContext {
    const mode = this;
    return {
      scene: this.scene,
      terrain: this.terrain,
      world: this.terrain.world,
      tile: this.terrain.tile,
      space: this.space,
      store: this.store,
      buildings: this.buildings,
      rails: this.rails,
      stations: this.stations,
      get layer() {
        return mode.layer;
      },
      get asking() {
        return mode.asking;
      },
      get hoveredUi() {
        return Navi.getHovered !== undefined;
      },
      mouseWorld: () => Camera.screenToWorld(InputManager.getMousePos()),
      mouseSpot: () => {
        const world = Camera.screenToWorld(InputManager.getMousePos());
        return { x: world.x / this.terrain.tile, y: world.y / this.terrain.tile };
      },
      mouseTile: () => this.terrain.world.worldToTile(Camera.screenToWorld(InputManager.getMousePos())),
      drawBox: (box, look, border) => this.drawBox(box, look, border),
      drawRect: (rect, look, border) => this.drawRect(rect, look, border),
      drawTiles: (tiles, color) => this.drawTiles(tiles, color),
      focus: (box) => this.focus(box),
      pop: (message) => popAt(InputManager.getMousePos(), message, UI_THEME.colors.lacking),
      hasMissing: (price) => this.saysMissing(price),
      confirmBuild: (title, price, check, build) => this.confirmBuild(title, price, check, build),
      confirmRemove: (label, warning, refund, check, remove) => this.confirmRemove(label, warning, refund, check, remove),
      clearSelection: () => this.pick(undefined),
      // telemetry: what a build paid for, for the session recording
      get selectedName() {
        return mode.selectedName;
      },
      extraRules: () => this.activeRules(),
    };
  }

  private activeRules(): BuildRule[] {
    const rules: BuildRule[] = [];
    for (const restriction of this.restrictions) {
      if (restriction.rule === undefined) continue;
      if (restriction.element !== undefined && restriction.element !== this.selected) continue;
      rules.push(restriction.rule);
    }
    return rules;
  }

  // paid at the yes: the resources and the room may have gone while the question was open
  private confirmBuild(
    title: string,
    price: ResourceCost,
    check: () => Refusal | undefined,
    build: () => void,
  ) {
    const shownTitle = this.selected !== undefined ? BUILD_ELEMENTS[this.selected].title : title;
    this.dialog = confirm(
      undefined,
      t("ui", "buildMenu.confirmBuild", { title: shownTitle }),
      () => {
        const refusal = check();
        if (refusal !== undefined) {
          popAt(InputManager.getMousePos(), refusal.reason, UI_THEME.colors.lacking);
          return;
        }
        if (!this.store.pay(price, FlowID.build, this.selectedName)) { // telemetry: flow reason
          popAt(InputManager.getMousePos(), t("ui", "buildMenu.noResourcesAnymore"), UI_THEME.colors.lacking);
          return;
        }
        build();
        this.pick(undefined);
      },
      {
        details: (content) => cost(content, costEntries(price, [])),
      },
    );
  }

  // asked again at the yes: state may have changed while the question was open
  private confirmRemove(
    label: string,
    warning: string | undefined,
    refund: () => ResourceCost,
    check: () => string | undefined,
    remove: () => void,
  ) {
    this.dialog = confirm(
      undefined,
      t("ui", "buildMenu.confirmRemove", { label: label }),
      () => {
        const problem = check();
        if (problem !== undefined) {
          popAt(InputManager.getMousePos(), problem, UI_THEME.colors.lacking);
          return;
        }
        const back = refund();
        remove();
        if (Object.keys(back).length > 0) this.store.addAll(back, FlowID.build);
      },
      {
        details: (content) => {
          if (warning !== undefined) text(content, warning, { color: UI_THEME.colors.lacking });
          const back = refund();
          if (Object.keys(back).length > 0) {
            const line = row(content, { fit: true });
            text(line, t("ui", "buildMenu.returns"), { color: UI_THEME.colors.muted });
            cost(line, costEntries(back, []));
          } else {
            text(content, t("ui", "buildMenu.nothingReturns"), { color: UI_THEME.colors.muted });
          }
        },
      },
    );
  }

  private saysMissing(price: ResourceCost) {
    const missing = this.store.missing(price);
    if (missing.length === 0) return false;
    const list = missing.map(([id, amount]) => `${formatAmount(id, amount)} ${RESOURCES[id].name}`);
    popAt(InputManager.getMousePos(), t("ui", "buildMenu.missingResources", { list: list.join(", ") }), UI_THEME.colors.lacking);
    return true;
  }

  private drawTiles(tiles: Position2D[], color = BUILD_LOOK.outline.inTheWay) {
    const tile = this.terrain.tile;
    for (const pos of tiles)
      Draw.rect({
        position: { x: pos.x * tile, y: pos.y * tile, z: SORT_ORDER.effects },
        size: { width: tile, height: tile },
        color: color,
      });
  }

  private drawBox(box: Box, look: OutlineLook, border: number) {
    const tile = this.terrain.tile;
    const ground = box.y < 0 ? SURFACE.ground : 0;
    Draw.rect({
      position: { x: box.x * tile, y: box.y * tile - ground, z: SORT_ORDER.effects },
      size: { width: box.w * tile, height: box.h * tile },
      color: look.fill,
      outline: { width: border * tile, color: look.border },
    });
  }

  private drawRect(rect: Rect, look: OutlineLook, border: number) {
    Draw.rect({
      position: { x: rect.x - rect.w / 2, y: rect.y - rect.h / 2, z: SORT_ORDER.effects },
      size: { width: rect.w, height: rect.h },
      rotation: rect.rotation,
      color: look.fill,
      outline: { width: border * this.terrain.tile, color: look.border },
    });
  }

  private focus(outline: Box) {
    const tile = this.terrain.tile;
    const width = outline.w * tile;
    const height = outline.h * tile;
    const view = Camera.getViewBounds;
    const zoom = Camera.getZoom;
    const screen = { width: (view.max.x - view.min.x) * zoom, height: (view.max.y - view.min.y) * zoom };
    const fit = Math.min(screen.width / width, screen.height / height) * BUILD.focus.share;
    Camera.setZoom(Math.min(Camera.getZoomTarget, fit));
    const from = { x: Camera.getPosition.x, y: Camera.getPosition.y };
    const to = { x: outline.x * tile + width / 2, y: outline.y * tile + height / 2 };
    // on real time: the bullet time doesn't slow it; a new focus takes the key over
    this.startCoroutine(
      function* glide(co) {
        yield co.tween(
          BUILD.focus.seconds,
          (progress) => Camera.setPosition(AxiomMath.lerpPos2D(from, to, progress)),
          "easeOutCubic",
        );
      },
      { key: "glide", time: "real" },
    );
  }
}
