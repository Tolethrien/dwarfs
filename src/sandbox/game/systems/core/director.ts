import PragmaSystem from "@pragma/system";
import InputManager from "@engine/inputManager";
import { Camera } from "@engine/camera/camera";
import type { ActionName } from "../../content/actions";
import { SURFACE } from "../../content/surface";
import { WORLD } from "../../sceneData";
import { campBottomRow } from "../../world/campZone";
import { startTile } from "../../world/shaftShape";
import type World from "../../world/world";
import Time from "@engine/time";
import { savedSection, type SaveIn, type SaveOut } from "../../save/saveFile";

export const DIRECTOR = {
  startZoom: 0.25,
  zoomSmoothing: 4,
  zoomLimits: { min: 0.0625, max: 4 },
};

export const CAMERA_ZONES = ["phase1", "all"] as const;
export type CameraZone = (typeof CAMERA_ZONES)[number];

export default class Director extends PragmaSystem {
  public zone: CameraZone = "phase1";
  private readonly move: Position2D = { x: 0, y: 0 };
  private readonly world: World;
  private loaded: SaveIn | undefined;

  constructor(internal: InternalPSProps) {
    super(internal);
    this.world = this.scene.sharedData.require(WORLD);
    this.loaded = savedSection(this.scene, "view");
  }

  // what the player looked at and how fast the game ran; paused: as the player left it, not by a menu
  public save(out: SaveOut, paused: boolean) {
    out.point(Camera.getPosition);
    out.f64(Camera.getZoomTarget);
    out.f64(Time.getTimeSpeed());
    out.bool(paused);
  }

  start(): void {
    Camera.setOrigin("center");
    Camera.setMode("free");
    Camera.setZoomLimits(DIRECTOR.zoomLimits.min, DIRECTOR.zoomLimits.max);
    Camera.setZoom(DIRECTOR.startZoom);
    const tile = startTile(this.world);
    const size = this.world.meta.tileInPixels;
    Camera.setPosition({ x: (tile.x + 0.5) * size, y: (tile.y + 0.5) * size });
    const loaded = this.loaded;
    this.loaded = undefined;
    if (loaded) {
      Camera.setPosition(loaded.point());
      Camera.setZoom(loaded.f64());
      Time.setTimeSpeed(loaded.f64());
      Time.setPaused(loaded.bool());
    }
    this.setZone(this.zone);
    Camera.setZoomSmoothing(DIRECTOR.zoomSmoothing);
    // the first frame lands on the start zoom instead of gliding there
    Camera.snap();
  }

  public setZone(zone: CameraZone) {
    this.zone = zone;
    const map = this.world.mapInPixels;
    const bottom = zone === "all" ? map.height : campBottomRow(this.world) * this.world.meta.tileInPixels;
    Camera.setBounds({ min: { x: 0, y: -SURFACE.height }, max: { x: map.width, y: bottom } });
  }

  update(): void {
    this.move.x = this.held("cameraRight") - this.held("cameraLeft");
    this.move.y = this.held("cameraDown") - this.held("cameraUp");
    Camera.pan(this.move);

    if (InputManager.onActionPressed("zoomIn")) Camera.zoomBy(1);
    if (InputManager.onActionPressed("zoomOut")) Camera.zoomBy(-1);
  }

  private held(action: ActionName) {
    return InputManager.onActionHold(action) ? 1 : 0;
  }
}
