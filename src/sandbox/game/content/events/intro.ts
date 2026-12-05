import { Camera } from "@engine/camera/camera";
import type { Vcam } from "@engine/camera/vcam";
import type Coroutine from "@engine/coroutines/coroutine";
import Time from "@engine/time";
import AxiomMath from "@axiom/math";
import Grid from "@axiom/grid";
import Noise from "@axiom/noise";
import { assert } from "@axiom/utils";
import type IntroDwarf from "../../actors/introDwarf";
import type IntroProp from "../../actors/introProp";
import type Station from "../../actors/station";
import { HEADQUARTERS } from "../../components/buildings/headquarters";
import Tavern from "../../components/buildings/tavern";
import { BACKGROUNDS, BackgroundsID } from "../backgrounds";
import { BlocksID } from "../blocks";
import { BUILD_ELEMENTS, BuildCategoryID, BuildElementID } from "../build";
import { FlowID } from "../resources";
import { DWARF_LOOK, getRandomDwarfName } from "../dwarfs";
import { BUILDINGS, BuildingsID, STRUCTURES } from "../structures";
import { SURFACE } from "../surface";
import { MAIN_TRAITS, MainTraitsID } from "../traits";
import { t, tList } from "../locales";
import { buildingPlaceAt, buildingSprite, type BuildingPlace } from "../../world/buildingShape";
import { shaftColumns, shaftHole, stationCrater } from "../../world/shaftShape";
import { showHud } from "../../ui/hud";
import type { StoryDirective, StoryPopup } from "../../ui/story";
import CutsceneStage from "../../story/stage";
import { guideUntil } from "../../story/guide";
import BuildMode from "../../systems/mine/buildMode";
import Buildings from "../../systems/mine/buildings";
import Stations from "../../systems/mine/stations";
import Roster, { type DwarfState } from "../../systems/dwarfs/roster";
import Calendar from "../../systems/core/calendar";
import GameMode, { VIEW } from "../../systems/core/gameMode";
import PlayerStats from "../../systems/core/playerStats";
import Discovery from "../../systems/world/discovery";
import MapView from "../../systems/world/mapView";
import Terrain from "../../systems/world/terrain";
import Vfx from "../../systems/world/vfx";
import type StoryEvents from "../../systems/core/storyEvents";

const INTRO = {
  hover: 24,
  curtain: { dawn: 1.4, close: 0.5, open: 0.6 },
  camera: {
    overGround: 220,
    startOffset: -350,
    zoom: {
      start: 0.55,
      close: 0.68,
      group: 0.45,
      hq: 0.54,
      blast: 0.36,
      drill: 0.52,
      shaftBlast: 0.18,
      wholeShaft: 0.2,
      launcher: 0.45,
      hqFollow: 0.55,
      cave: 0.35,
    },
    panSeconds: 1.1,
    returnSeconds: 1.4,
  },
  walk: {
    speed: 520,
    runSpeed: 760,
    gap: { min: 55, max: 185 },
    enterGap: 0.25,
    startOffset: 520,
    safeMargin: 260,
    edgeMargin: 90,
    stagger: { delay: 0.45, yJitter: 10, speedMin: 0.94, speedMax: 0.99 },
  },
  drill: { secondsPerTile: 0.11, airSecondsPerTile: 0.035, tipOffset: 38, shake: 0.14 },
  drop: { seconds: 1.0 },
  blast: {
    top: {
      scale: 0.65,
      cascade: 0.09,
      dirtDepth: 1,
      dirtNoise: 2,
      dirtFrequency: 0.45,
      shake: 0.55,
      visualRadius: 230,
      radius: 650,
      intensity: 2.0,
      seconds: 0.4,
      color: [255, 200, 120, 255] as RGBA,
      screenFlash: { amount: 0.25, seconds: 0.22 },
    },
    shaft: {
      shake: 1.0,
      visualRadius: 850,
      radius: 1800,
      intensity: 3.2,
      seconds: 0.7,
      color: [255, 185, 95, 255] as RGBA,
      screenFlash: { amount: 0.75, seconds: 0.55 },
    },
  },
  pause: {
    blackHold: 1.0,
    titleHold: 3.2,
    hourLaterHold: 2.4,
    nextMorningHold: 2.6,
    beforeLine: 0.7,
    afterEnterHq: 2.0,
    beforeButton: 1.2,
    betweenSpeakers: 0.75,
    fuseTop: 1.8,
    fuseCrater: 0.85,
    afterBlast: 1.2,
    afterCrater: 1.5,
    peasantCascade: 0.26,
    hold: {
      spot: 3.8,
      call: 3.2,
      letsGo: 1.8,
      here: 2.4,
      council: 3.6,
      councilLong: 4.6,
      worked: 2.4,
      mainToy: 2.8,
      workedAgain: 2.4,
      fetchPeasants: 3.8,
      toWork: 2.4,
      peasantReply: 2.2,
      greatWork: 2.2,
      restInHall: 3.6,
      restReply: 2.0,
      tomorrowCamp: 2.8,
    },
  },
  council: [
    { side: -1, long: false },
    { side: 1, long: false },
    { side: -1, long: true },
    { side: 1, long: true },
    { side: -1, long: false },
  ],
  niche: { margin: 4.5, jag: 0.72, frequency: 0.14, detail: 0.32 },
  shiftHours: 4,
  outro: { zoomOutSeconds: 2.0, hudFadeMs: 2000 },
  companions: 3,
  peasants: 6,
  crackedRows: 2,
};

type IntroPopupID = "shaft" | "shaftLauncher" | "tavernNeed" | "tavernDug" | "tavernReady" | "applications" | "stationIntro";

function introPopup(id: IntroPopupID): StoryPopup {
  return {
    title: t("intro", `popups.${id}.title`),
    lines: tList("intro", `popups.${id}.lines`),
  };
}

function introDirective(defaultName: string): StoryDirective {
  const hour = `${String(HEADQUARTERS.subsidy.hour).padStart(2, "0")}:00`;
  return {
    title: t("intro", "directive.title"),
    salutation: t("intro", "directive.salutation"),
    lines: tList("intro", "directive.lines"),
    signature: t("intro", "directive.signature"),
    hint: {
      title: t("intro", "directive.hintTitle"),
      text: t("intro", "directive.hint", { beer: HEADQUARTERS.subsidy.beer, hour: hour }),
    },
    divider: t("intro", "directive.divider"),
    prompt: t("intro", "directive.prompt"),
    placeholder: defaultName,
    confirm: t("intro", "directive.confirm"),
    defaultName: defaultName,
  };
}

export function* playIntro(co: Coroutine, story: StoryEvents) {
  yield* new Intro(story).play(co);
}

class Intro {
  private readonly stage: CutsceneStage;
  private readonly lockedTiles: Position2D[] = [];
  private readonly filledOutlineTiles: Position2D[] = [];
  private tavernPlace: BuildingPlace | undefined;
  private shaftSpawned = false;
  private shaftCarved = false;
  private launcherBuilt = false;
  private partyCrewDismissed = false;
  private readonly buildings: Buildings;
  private readonly buildMode: BuildMode;
  private readonly calendar: Calendar;
  private readonly discovery: Discovery;
  private readonly gameMode: GameMode;
  private readonly mapView: MapView;
  private readonly playerStats: PlayerStats;
  private readonly roster: Roster;
  private readonly stations: Stations;
  private readonly terrain: Terrain;
  private readonly vfx: Vfx;

  constructor(private readonly story: StoryEvents) {
    const scene = story.scene;
    this.stage = new CutsceneStage(story);
    this.buildings = scene.getSystem(Buildings);
    this.buildMode = scene.getSystem(BuildMode);
    this.calendar = scene.getSystem(Calendar);
    this.discovery = scene.getSystem(Discovery);
    this.gameMode = scene.getSystem(GameMode);
    this.mapView = scene.getSystem(MapView);
    this.playerStats = scene.getSystem(PlayerStats);
    this.roster = scene.getSystem(Roster);
    this.stations = scene.getSystem(Stations);
    this.terrain = scene.getSystem(Terrain);
    this.vfx = scene.getSystem(Vfx);
  }

  public *play(co: Coroutine) {
    const ui = this.story.ui;
    const stage = this.stage;
    co.take(this.story.hold({ stopClock: true, hideHud: true, muteToasts: true, muteGlossary: true, resetSpeed: true }));
    co.take(stage);
    co.defer(() => this.finish());

    stage.openLetterbox();
    ui.curtain.snap(true);
    this.mapView.mistShown = false;
    this.crackShaftTop();

    const center = this.shaftCenter;
    const vcam = stage.claimCamera({ blend: 0 });
    vcam.moveTo({ x: center.x + INTRO.camera.startOffset, y: this.cameraY }, { duration: 0 });
    vcam.zoomTo(INTRO.camera.zoom.start, { duration: 0 });
    yield co.waitFrames(1);

    // Scene 1: dark screen, leader arrives at shaft spot
    yield co.waitSeconds(INTRO.pause.blackHold);
    yield* stage.titleCard(co, t("intro", "lines.dark"), INTRO.pause.titleHold);

    const leader = stage.spawnDwarf({ x: center.x - INTRO.walk.startOffset, y: this.dwarfY });
    if (!co.isSkipping) {
      yield co.all([
        ui.curtain.brighten(INTRO.curtain.dawn * 1000),
        co.start((child) => stage.walk(child, [leader], [center.x], INTRO.walk.speed * 0.75, this.walkCam(vcam))),
      ]);
    } else {
      leader.transform.teleport(center.x, this.dwarfY);
    }

    if (!co.isSkipping) yield vcam.zoomTo(INTRO.camera.zoom.close, { duration: INTRO.camera.panSeconds, easing: "easeInOutSine" });
    yield* stage.say(co, leader, t("intro", "lines.spot"), INTRO.pause.hold.spot);
    yield co.waitSeconds(INTRO.pause.beforeLine);
    yield* stage.say(co, leader, t("intro", "lines.call"), INTRO.pause.hold.call);

    // Scene 2: 3 companions join, march right to HQ, build HQ, enter gate
    const companions = this.spawnCompanions(center.x);
    if (!co.isSkipping) {
      const joinTargets = this.spreadTargets(center.x, companions.length, -1);
      yield co.all([
        vcam.zoomTo(INTRO.camera.zoom.group, { duration: INTRO.camera.panSeconds, easing: "easeInOutSine" }),
        co.start((child) => stage.walk(child, companions, joinTargets, INTRO.walk.speed, { stagger: INTRO.walk.stagger })),
      ]);
    }

    yield co.waitSeconds(INTRO.pause.beforeLine * 0.6);
    yield* stage.say(co, leader, t("intro", "lines.letsGo"), INTRO.pause.hold.letsGo);

    const hqDoor = this.hqDoor;
    const squad = [leader, ...companions];
    const hqTargets = [hqDoor.x, ...this.spreadTargets(hqDoor.x, companions.length, -1)];
    if (!co.isSkipping) {
      yield* stage.walk(co, squad, hqTargets, INTRO.walk.speed, this.walkCam(vcam));
    }

    yield* stage.say(co, leader, t("intro", "lines.here"), INTRO.pause.hold.here);
    yield* stage.offer(co, t("intro", "buttons.setUpHeadquarters"), INTRO.pause.beforeButton);

    if (!co.isSkipping) yield ui.curtain.darken(INTRO.curtain.close * 1000);
    this.buildings.show(BuildingsID.headquarters, true);
    if (!co.isSkipping) {
      vcam.moveTo({ x: hqDoor.x, y: this.cameraY }, { duration: 0 });
      vcam.zoomTo(INTRO.camera.zoom.hq, { duration: 0 });
      yield ui.curtain.brighten(INTRO.curtain.open * 1000);
      yield* stage.enterGate(co, squad, hqDoor.x, INTRO.walk.speed * 0.65, INTRO.walk.enterGap);
    }
    stage.clearDwarfs();

    // Scene 3: council inside HQ
    if (!co.isSkipping) {
      const hqBox = this.hqBox;
      const councilLines = tList("intro", "lines.council");
      yield co.waitSeconds(INTRO.pause.afterEnterHq);
      for (const [index, entry] of INTRO.council.entries()) {
        if (co.isSkipping) break;
        const speakerPos = { x: hqDoor.x + entry.side * 90, y: hqBox.y + hqBox.h * 0.55 };
        const hold = entry.long ? INTRO.pause.hold.councilLong : INTRO.pause.hold.council;
        yield* stage.sayAt(co, speakerPos, councilLines[index], hold, 0);
        yield co.waitSeconds(INTRO.pause.betweenSpeakers);
      }
    }

    yield* stage.offer(co, t("intro", "buttons.buildShaft"), INTRO.pause.beforeButton);

    // Scene 4: exit HQ, plant charges, blow up top cracked obsidian
    const returning = this.spawnAtGate(hqDoor.x, INTRO.companions + 1);
    const boss = returning[0];
    const crew = returning.slice(1);
    if (!co.isSkipping) {
      yield vcam.zoomTo(INTRO.camera.zoom.group, { duration: INTRO.camera.panSeconds * 0.7, easing: "easeInOutSine" });
      const chargePositions = this.topChargePositions(returning.length);
      const plantTargets = chargePositions.map((pos) => pos.x).reverse();
      yield* stage.walk(co, returning, plantTargets, INTRO.walk.speed, this.walkCam(vcam));

      const charges = chargePositions.map((pos) => stage.spawnProp("bomb", pos, INTRO.blast.top.scale));
      yield co.waitSeconds(0.4);
      const safeTargets = this.splitAroundShaft(returning.length, INTRO.walk.safeMargin);
      yield co.all([
        vcam.zoomTo(INTRO.camera.zoom.blast, { duration: 0.7, easing: "easeInOutSine" }),
        vcam.moveTo({ x: center.x, y: this.cameraY }, { duration: 0.7, easing: "easeInOutSine" }),
        co.start((child) => stage.walk(child, returning, safeTargets, INTRO.walk.runSpeed, { stagger: INTRO.walk.stagger })),
      ]);
      yield* stage.sayAt(co, { x: center.x, y: -SURFACE.ground - 20 }, t("intro", "lines.fuse"), INTRO.pause.fuseTop, 56);
      yield co.start((child) => this.blowUpTopObsidian(child, charges, chargePositions));
      yield co.waitSeconds(INTRO.pause.afterBlast);

      const edgeTargets = this.splitAroundShaft(returning.length, INTRO.walk.edgeMargin);
      yield co.all([
        vcam.moveTo({ x: center.x, y: this.cameraY }, { duration: INTRO.camera.panSeconds, easing: "easeInOutSine" }),
        vcam.zoomTo(INTRO.camera.zoom.group, { duration: INTRO.camera.panSeconds, easing: "easeInOutSine" }),
        co.start((child) => stage.walk(child, returning, edgeTargets, INTRO.walk.speed, { stagger: INTRO.walk.stagger })),
      ]);
      yield* stage.say(co, crew[0], t("intro", "lines.worked"), INTRO.pause.hold.worked);
      yield co.waitSeconds(INTRO.pause.beforeLine * 0.6);
      yield* stage.say(co, boss, t("intro", "lines.mainToy"), INTRO.pause.hold.mainToy);
    }

    // Scene 5: drill 1-tile column down, drop second bomb, carve crater
    if (!co.isSkipping) yield* this.runDrillAndCrater(co, vcam, center.x);

    // Scene 6: summon peasants, "An hour later...", 6 peasants arrive, build shaft
    let peasants: IntroDwarf[] = [];
    if (!co.isSkipping) {
      yield co.all([
        vcam.moveTo({ x: center.x, y: this.cameraY }, { duration: INTRO.camera.returnSeconds, easing: "easeInOutSine" }),
        vcam.zoomTo(INTRO.camera.zoom.group, { duration: INTRO.camera.returnSeconds, easing: "easeInOutSine" }),
      ]);
      yield* stage.say(co, crew[1], t("intro", "lines.workedAgain"), INTRO.pause.hold.workedAgain);
      yield co.waitSeconds(INTRO.pause.beforeLine * 0.6);
      yield* stage.say(co, boss, t("intro", "lines.fetchPeasants"), INTRO.pause.hold.fetchPeasants);

      const scout = crew[2];
      const offLeft = Camera.getViewBounds.min.x - DWARF_LOOK.cell * 2;
      yield* stage.walk(co, [scout], [offLeft], INTRO.walk.runSpeed, { stagger: INTRO.walk.stagger });

      yield* stage.titleCut(co, t("intro", "lines.hourLater"), INTRO.pause.hourLaterHold, INTRO.curtain.close);

      peasants = this.spawnPeasants(offLeft);
      const returningGroup = [scout, ...peasants];
      scout.transform.teleport(offLeft, this.dwarfY);
      yield ui.curtain.brighten(INTRO.curtain.open * 1000);

      const arriveTargets = [center.x - 160, ...this.spreadTargets(center.x - 160, peasants.length, -1)];
      yield* stage.walk(co, returningGroup, arriveTargets, INTRO.walk.speed, { stagger: INTRO.walk.stagger });
      yield co.waitSeconds(INTRO.pause.beforeLine * 0.5);
      yield* stage.say(co, boss, t("intro", "lines.toWork"), INTRO.pause.hold.toWork);
      yield* stage.chorus(co, peasants, tList("intro", "lines.peasants"), INTRO.pause.peasantCascade, INTRO.pause.hold.peasantReply);

      yield ui.curtain.darken(INTRO.curtain.close * 1000);
    }

    stage.clearProps();
    this.spawnShaft();

    // Scene 7: wrap up the day, everyone returns to HQ, "Next morning..."
    if (!co.isSkipping) {
      vcam.moveTo({ x: center.x, y: this.cameraY }, { duration: 0 });
      vcam.zoomTo(INTRO.camera.zoom.group, { duration: 0 });
      yield ui.curtain.brighten(INTRO.curtain.open * 1000);
      yield co.waitSeconds(INTRO.pause.beforeLine);
      yield* stage.say(co, boss, t("intro", "lines.greatWork"), INTRO.pause.hold.greatWork);
      yield co.waitSeconds(INTRO.pause.beforeLine * 0.5);
      yield* stage.say(co, boss, t("intro", "lines.restInHall"), INTRO.pause.hold.restInHall);
      yield co.waitSeconds(INTRO.pause.betweenSpeakers * 0.6);
      yield* stage.say(co, crew[0], t("intro", "lines.restReply"), INTRO.pause.hold.restReply);
      yield co.waitSeconds(INTRO.pause.betweenSpeakers * 0.6);
      yield* stage.say(co, boss, t("intro", "lines.tomorrowCamp"), INTRO.pause.hold.tomorrowCamp);

      const everyone = [...returning, ...peasants];
      yield* stage.marchIntoGate(co, everyone, hqDoor.x, INTRO.walk.speed, vcam, this.cameraY, INTRO.walk.stagger);
      stage.clearDwarfs();

      yield* stage.titleCut(co, t("intro", "lines.nextMorning"), INTRO.pause.nextMorningHold, INTRO.curtain.close);
    } else {
      stage.clearDwarfs();
    }

    // Scene 8: morning overview of the whole shaft + interactive tutorial
    if (!co.isSkipping) {
      vcam.moveTo(this.wholeShaftTarget, { duration: 0 });
      vcam.zoomTo(INTRO.camera.zoom.wholeShaft, { duration: 0 });
      this.placeCameraAtShaft();
      yield ui.curtain.brighten(INTRO.curtain.open * 1000);
      yield* stage.popup(co, introPopup("shaft"));
      yield* this.teachShaftLauncher(co);
      yield* this.teachDigTavern(co);
      yield* this.teachBuildTavern(co);
      yield* this.teachTavern(co);
      yield* this.teachBottomStation(co);
      yield* this.finishOutro(co);
    }
    if (co.isSkipping) yield* this.completeForSkip(co);
  }

  private *runDrillAndCrater(co: Coroutine, vcam: Vcam, centerX: number) {
    const world = this.terrain.world;
    const tile = this.terrain.tile;
    const columns = shaftColumns(world);
    const drillCol = Math.floor((columns.from + columns.to) / 2);
    const drillX = (drillCol + 0.5) * tile;
    const midRow = Math.floor(STRUCTURES.shaft.startDepth / 2);
    const midY = (midRow + 0.5) * tile;

    const drill = this.stage.spawnProp("drill", { x: drillX, y: 0 });
    yield co.all([
      vcam.moveTo({ x: drillX, y: tile * 2 }, { duration: 0.7, easing: "easeInOutSine" }),
      vcam.zoomTo(INTRO.camera.zoom.drill, { duration: 0.7, easing: "easeInOutSine" }),
    ]);

    yield co.start((child) => this.drillColumn(child, vcam, drill, drillCol, drillX, midRow));
    this.stage.removeProp(drill);
    if (co.isSkipping) return;

    yield co.waitSeconds(0.4);
    yield co.all([
      vcam.moveTo({ x: centerX, y: this.cameraY }, { duration: INTRO.camera.returnSeconds, easing: "easeInOutSine" }),
      vcam.zoomTo(INTRO.camera.zoom.group, { duration: INTRO.camera.returnSeconds, easing: "easeInOutSine" }),
    ]);
    yield co.waitSeconds(0.5);

    const bomb = this.stage.spawnProp("bomb", { x: drillX, y: -SURFACE.ground });
    yield co.start((child) => this.dropBomb(child, vcam, bomb, drillX, midY));
    if (co.isSkipping) return;

    yield vcam.zoomTo(INTRO.camera.zoom.shaftBlast, { duration: 0.7, easing: "easeInOutSine" });
    yield* this.stage.sayAt(co, { x: drillX, y: midY }, t("intro", "lines.fuse"), INTRO.pause.fuseCrater, 56);
    this.stage.removeProp(bomb);
    this.blowUpShaft({ x: drillX, y: midY });
    yield co.waitSeconds(INTRO.pause.afterCrater);
  }

  private *drillColumn(co: Coroutine, vcam: Vcam, drill: IntroProp, col: number, drillX: number, midRow: number) {
    const world = this.terrain.world;
    const tile = this.terrain.tile;
    const config = INTRO.drill;
    vcam.follow(() => ({ x: drillX, y: drill.transform.getPosition().y + config.tipOffset }));
    for (let gy = 0; gy <= midRow; gy++) {
      const solid = world.getType(col, gy) !== BlocksID.air;
      let broken = !solid;
      if (!co.isSkipping) {
        const fromY = gy * tile;
        const toY = (gy + 1) * tile;
        const duration = solid ? config.secondsPerTile : config.airSecondsPerTile;
        yield co.tween(duration, (progress) => {
          const y = AxiomMath.lerp(fromY, toY, progress);
          drill.transform.teleport(drillX, y - config.tipOffset);
          if (!broken && progress >= 0.5) {
            broken = true;
            this.terrain.place(col, gy, BlocksID.air);
            Camera.shake(config.shake);
          }
        });
      }
      if (!broken) this.terrain.place(col, gy, BlocksID.air);
      this.discovery.revealTiles([{ x: col, y: gy }]);
    }
    vcam.moveTo({ x: drillX, y: (midRow + 1) * tile }, { duration: 0 });
  }

  private *dropBomb(co: Coroutine, vcam: Vcam, bomb: IntroProp, drillX: number, midY: number) {
    vcam.follow(() => bomb.transform.getPosition());
    yield co.tween(
      INTRO.drop.seconds,
      (progress) => bomb.transform.teleport(drillX, AxiomMath.lerp(-SURFACE.ground, midY, progress)),
      "easeInQuad",
    );
    vcam.moveTo({ x: drillX, y: midY }, { duration: 0 });
  }

  private *blowUpTopObsidian(co: Coroutine, charges: IntroProp[], positions: Position2D[]) {
    const world = this.terrain.world;
    const columns = shaftColumns(world);
    const span = columns.to - columns.from + 1;
    const count = charges.length;
    const blast = INTRO.blast.top;
    const noise = new Noise(7);
    for (let index = 0; index < count; index++) {
      if (index > 0 && !co.isSkipping) yield co.waitSeconds(blast.cascade);
      this.stage.removeProp(charges[index]);
      const fromCol = columns.from + Math.floor((index * span) / count);
      const toCol = columns.from + Math.floor(((index + 1) * span) / count) - 1;
      const cleared: Position2D[] = [];
      for (let gx = fromCol; gx <= toCol; gx++) {
        for (let gy = 0; gy < INTRO.crackedRows; gy++) {
          const type = world.getType(gx, gy);
          if (type !== BlocksID.crackedObsidian && type !== BlocksID.obsidian) continue;
          this.terrain.place(gx, gy, BlocksID.air);
          cleared.push({ x: gx, y: gy });
        }
        const share = span > 1 ? (gx - columns.from) / (span - 1) : 0.5;
        const arch = Math.sin(share * Math.PI) ** 0.7;
        const wave = noise.perlin1D(gx * blast.dirtFrequency) * 0.5 + 0.5;
        const extraRows = Math.round(arch * (blast.dirtDepth + wave * blast.dirtNoise));
        for (let gy = INTRO.crackedRows; gy < INTRO.crackedRows + extraRows; gy++) {
          this.terrain.clear(gx, gy);
          cleared.push({ x: gx, y: gy });
        }
      }
      this.discovery.revealTiles(cleared);
      if (!co.isSkipping) {
        this.vfx.blast({
          position: positions[index],
          radius: blast.visualRadius,
          color: blast.color,
          shake: blast.shake,
          screenFlash: blast.screenFlash,
          light: { radius: blast.radius, intensity: blast.intensity, seconds: blast.seconds },
        });
      }
    }
  }

  private blowUpShaft(pos: Position2D) {
    this.mapView.mistShown = true;
    this.carveShaft(false);
    const blast = INTRO.blast.shaft;
    this.vfx.blast({
      position: pos,
      radius: blast.visualRadius,
      color: blast.color,
      shake: blast.shake,
      screenFlash: blast.screenFlash,
      light: { radius: blast.radius, intensity: blast.intensity, seconds: blast.seconds },
    });
  }

  private carveShaft(silent: boolean) {
    if (this.shaftCarved) return;
    this.shaftCarved = true;
    const world = this.terrain.world;
    const noise = new Noise(1);
    const depth = STRUCTURES.shaft.startDepth;
    const hole = shaftHole(world, noise, 0, depth);
    const crater = stationCrater(world, noise, depth);
    for (const tile of hole.structure) {
      this.terrain.place(tile.x, tile.y, BlocksID.air);
      if (!silent) this.mapView.addDust(tile.x, tile.y, 0.9);
    }
    for (const tile of [...hole.open, ...crater]) {
      this.terrain.clear(tile.x, tile.y);
      if (!silent) this.mapView.addDust(tile.x, tile.y, 0.9);
    }
    this.discovery.revealTiles([...hole.structure, ...hole.open, ...crater]);
  }

  private *teachShaftLauncher(co: Coroutine) {
    this.gameMode.block([...VIEW, "select"]);
    const tavernHeight = BUILDINGS[BuildingsID.tavern].size.height;
    const half = Math.floor(tavernHeight / 2);
    const minRow = INTRO.crackedRows + 4 + half;
    const maxRow = STRUCTURES.shaft.startDepth - (tavernHeight - half) - 2;
    const buildLock = co.take(
      this.buildMode.restrict({
        allow: [BuildElementID.shaftLauncher],
        element: BuildElementID.shaftLauncher,
        rule: {
          check(placement) {
            if (placement.base !== undefined && (placement.base.y < minRow || placement.base.y > maxRow)) {
              return { reason: t("intro", "lines.launcherPlacement"), tiles: [] };
            }
            return undefined;
          },
        },
      }),
    );

    const building = () => this.gameMode.is("build");
    const placed = () => this.stations.shaftLaunchers.length > 0;
    const handOver = () => this.stage.handOver();

    this.story.ui.setChecklist({
      title: t("intro", "checklists.shaftLauncher.title"),
      items: [
        { label: t("intro", "checklists.shaftLauncher.place"), done: placed },
        { label: t("intro", "checklists.shaftLauncher.closeBuild"), done: () => placed() && !building() },
      ],
    });

    yield* guideUntil(co, this.story, {
      done: placed,
      steps: [
        {
          when: () => !building(),
          hint: t("intro", "lines.openBuild"),
          onEnter: () => this.gameMode.allowInCutscene("toggleBuild"),
        },
        {
          when: () => this.buildMode.category !== BuildCategoryID.shafts,
          onEnter: handOver,
          guides: [{ tag: `build:category:${BuildCategoryID[BuildCategoryID.shafts]}`, message: t("intro", "lines.pickShafts") }],
        },
        {
          when: () => this.buildMode.selected !== BuildElementID.shaftLauncher,
          onEnter: handOver,
          guides: [{ tag: `build:element:${BuildElementID[BuildElementID.shaftLauncher]}`, message: t("intro", "lines.pickLauncher") }],
        },
        {
          when: () => true,
          onEnter: handOver,
          once: (child) => this.stage.popup(child, introPopup("shaftLauncher")),
          hint: t("intro", "lines.placeLauncher"),
        },
      ],
    });

    buildLock.release();
    if (placed()) this.launcherBuilt = true;
    if (!co.isSkipping && building()) {
      yield* guideUntil(co, this.story, {
        done: () => !building(),
        steps: [{ when: () => true, hint: t("intro", "lines.closeBuild") }],
      });
    }
    this.story.ui.clearChecklist();
  }

  private *teachDigTavern(co: Coroutine) {
    if (co.isSkipping) return;
    const station = this.stations.shaftLaunchers[0];
    if (station === undefined) return;
    this.lockTavernOutline(station);
    yield* this.stage.popup(co, introPopup("tavernNeed"));
    if (co.isSkipping) return;

    const ui = this.story.ui;
    const launcher = this.stations.launcherOf(station);
    const body = launcher.tiles;
    const tile = this.terrain.tile;
    const launcherBox = { x: body.x * tile, y: body.y * tile, w: body.w * tile, h: body.h * tile };
    const launcherSpot = { x: (body.x + body.w / 2) * tile, y: (body.y + body.h / 2) * tile };
    const base = this.tavernPlace?.base ?? body;
    const caveSpot = { x: (base.x + base.w / 2) * tile, y: (base.y + base.h / 2) * tile };

    const anyIs = (state: DwarfState) => this.roster.dwarfs.some((dwarf) => this.roster.stateOf(dwarf) === state);
    const activeCount = () => this.roster.dwarfs.filter((dwarf) => this.roster.stateOf(dwarf) !== "tavern").length;
    let orderedDone = false;
    let shotDone = false;
    let leftCave = false;

    const blockBuildings = co.take(this.buildings.restrictClicks("none"));
    this.gameMode.block([...VIEW, "toggleBuild"]);
    this.gameMode.unblock(["select"]);
    yield* this.stage.glideTo(co, launcherSpot, INTRO.camera.zoom.launcher, 0.9);
    if (co.isSkipping) return;

    ui.setChecklist({
      title: t("intro", "checklists.digTavern.title"),
      items: [
        { label: t("intro", "checklists.digTavern.order"), done: () => orderedDone || activeCount() > 0 },
        { label: t("intro", "checklists.digTavern.shoot"), done: () => shotDone || anyIs("working") || this.isTavernCaveDug() },
        {
          label: t("intro", "checklists.digTavern.clear"),
          done: () => this.isTavernCaveDug(),
          progress: () => this.tavernCaveProgress(),
        },
        { label: t("intro", "checklists.digTavern.return"), done: () => leftCave },
      ],
    });

    // Step 1: order a dwarf to the launcher
    yield* guideUntil(co, this.story, {
      done: () => activeCount() > 0,
      steps: [
        {
          when: () => !this.stations.isMenuOpen,
          hint: t("intro", "lines.clickLauncher"),
          worldSpotlight: launcherBox,
        },
        {
          when: () => true,
          guides: [{ tag: "station:order", message: t("intro", "lines.orderDwarf") }],
          worldSpotlight: launcherBox,
        },
      ],
    });
    if (co.isSkipping) return;
    orderedDone = true;

    // Step 2: follow the dwarf riding down to the launcher, then frame the cave
    this.stations.closeMenu();
    yield* this.watchDwarfRide(co, launcher, caveSpot);
    if (co.isSkipping) return;

    // Step 3: first shot tutorial
    yield* guideUntil(co, this.story, {
      done: () => anyIs("working") || this.isTavernCaveDug(),
      steps: [
        { when: () => this.gameMode.is("shoot"), hint: t("intro", "lines.aimShoot") },
        {
          when: () => this.stations.isMenuOpen,
          guides: [{ tag: "station:shoot", message: t("intro", "lines.pressShoot") }],
          worldSpotlight: launcherBox,
        },
        { when: () => true, hint: t("intro", "lines.clickLauncher"), worldSpotlight: launcherBox },
      ],
    });
    shotDone = true;

    // Step 4: after 6s of digging introduce the x2 speed button, then wait for the cave to be cleared
    if (!co.isSkipping && !this.isTavernCaveDug()) {
      ui.hint(t("intro", "lines.digTavern"));
      yield co.race([co.waitSeconds(6), co.waitUntil(() => this.isTavernCaveDug(), { skippable: true })]);
    }
    if (!co.isSkipping && !this.isTavernCaveDug()) {
      this.calendar.restrictClock([1, 2]);
      yield* guideUntil(co, this.story, {
        done: () => Time.getTimeSpeed() >= 2 || this.isTavernCaveDug(),
        steps: [{ when: () => true, guides: [{ tag: "clock:speed2", message: t("intro", "lines.speedUp") }] }],
      });
    }
    if (!co.isSkipping && !this.isTavernCaveDug()) {
      yield* guideUntil(co, this.story, {
        done: () => this.isTavernCaveDug(),
        steps: [{ when: () => true, hint: t("intro", "lines.digTavern") }],
      });
    }

    this.stations.closeMenu();
    this.stations.recall(station, true);
    this.calendar.restrictClock(undefined);
    Time.setTimeSpeed(1);
    blockBuildings.release();

    if (!co.isSkipping) {
      ui.hint(t("intro", "lines.waitLeaveCave"));
      yield co.start((child) => this.waitDwarfsLeaveCave(child));
      leftCave = true;
    }
    ui.clearChecklist();
    this.unlockTavernOutline();
    if (!co.isSkipping) yield* this.stage.popup(co, introPopup("tavernDug"));
  }

  private *waitDwarfsLeaveCave(co: Coroutine) {
    const columns = shaftColumns(this.terrain.world);
    const tile = this.terrain.tile;
    const minX = columns.from * tile;
    const maxX = (columns.to + 1) * tile;
    const allInShaft = () =>
      this.roster.dwarfs.every((dwarf) => {
        if (this.roster.stateOf(dwarf) === "tavern" || !dwarf.getAlive()) return true;
        const x = dwarf.transform.getPosition().x;
        return x >= minX && x <= maxX;
      });
    yield* this.stage.waitAtSpeed(co, 3, allInShaft);
  }

  private *teachBuildTavern(co: Coroutine) {
    if (co.isSkipping) return;
    const building = () => this.gameMode.is("build");
    const launcherGone = () => this.stations.shaftLaunchers.length === 0;
    const tavernBuilt = () => this.buildings.placeOf(BuildingsID.tavern) !== undefined;

    this.gameMode.unblock(["toggleBuild"]);
    this.story.ui.setChecklist({
      title: t("intro", "checklists.buildTavern.title"),
      items: [
        { label: t("intro", "checklists.buildTavern.remove"), done: launcherGone },
        { label: t("intro", "checklists.buildTavern.build"), done: tavernBuilt },
        { label: t("intro", "checklists.buildTavern.closeBuild"), done: () => tavernBuilt() && !building() },
      ],
    });

    // Step 1: remove the temporary shaft launcher
    const lockAll = co.take(this.buildMode.restrict({ allow: [] }));
    yield* guideUntil(co, this.story, {
      done: launcherGone,
      steps: [
        { when: () => !building(), hint: t("intro", "lines.openBuild") },
        { when: () => !this.buildMode.removing, guides: [{ tag: "build:remove", message: t("intro", "lines.clickRemove") }] },
        { when: () => true, hint: t("intro", "lines.removeLauncher") },
      ],
    });
    lockAll.release();
    if (co.isSkipping) return;

    // Step 2: build the tavern in the dug-out cave
    const onlyTavern = co.take(this.buildMode.restrict({ allow: [BuildElementID.tavern] }));
    if (this.buildMode.removing) this.buildMode.toggleRemoving();

    yield* guideUntil(co, this.story, {
      done: tavernBuilt,
      steps: [
        { when: () => !building(), hint: t("intro", "lines.openBuild") },
        { when: () => this.buildMode.removing, guides: [{ tag: "build:remove", message: t("intro", "lines.clickRemove") }] },
        {
          when: () => this.buildMode.category !== BuildCategoryID.buildings,
          guides: [{ tag: `build:category:${BuildCategoryID[BuildCategoryID.buildings]}`, message: t("intro", "lines.pickBuildings") }],
        },
        {
          when: () => this.buildMode.selected !== BuildElementID.tavern,
          guides: [{ tag: `build:element:${BuildElementID[BuildElementID.tavern]}`, message: t("intro", "lines.pickTavern") }],
        },
        { when: () => true, hint: t("intro", "lines.placeTavern") },
      ],
    });
    onlyTavern.release();

    if (!co.isSkipping && building()) {
      yield* guideUntil(co, this.story, {
        done: () => !building(),
        steps: [{ when: () => true, hint: t("intro", "lines.closeBuild") }],
      });
    }
    this.story.ui.clearChecklist();
  }

  private *teachTavern(co: Coroutine) {
    yield* this.stage.popup(co, introPopup("tavernReady"));
    this.dismissPartyCrew();
    if (co.isSkipping) return;

    const actor = this.buildings.actorOf(BuildingsID.tavern);
    yield co.waitUntil(() => actor === undefined || actor.getAlive());
    const tavern = this.tavern();
    if (tavern === undefined) return;
    if (co.isSkipping) {
      tavern.hireAll();
      return;
    }

    this.buildings.highlight(BuildingsID.tavern, true);
    const onlyTavern = co.take(this.buildings.restrictClicks([BuildingsID.tavern]));
    this.gameMode.unblock(["select"]);
    this.gameMode.block([...VIEW, "toggleBuild"]);

    const crew = tavern.startCrew;
    const hired = () => this.roster.dwarfs.length >= crew;
    this.story.ui.setChecklist({
      title: t("intro", "checklists.hireCrew.title"),
      items: [
        { label: t("intro", "checklists.hireCrew.hire"), done: hired },
        { label: t("intro", "checklists.hireCrew.close"), done: () => hired() && !tavern.isOpen },
      ],
    });
    yield* guideUntil(co, this.story, {
      done: hired,
      steps: [
        { when: () => !tavern.isOpen, hint: t("intro", "lines.clickTavern") },
        {
          when: () => true,
          once: (child) => this.introduceApplicants(child, tavern),
          guides: [{ tag: "tavern:hire", message: t("intro", "lines.hireInterns"), spotlight: true }],
        },
      ],
    });
    onlyTavern.release();
    if (co.isSkipping) {
      tavern.hireAll();
      return;
    }
    this.buildings.highlight(BuildingsID.tavern, false);
    yield* guideUntil(co, this.story, {
      done: () => !tavern.isOpen,
      steps: [{ when: () => true, hint: t("intro", "lines.closeTavern") }],
    });
    this.story.ui.clearChecklist();
  }

  private *introduceApplicants(co: Coroutine, tavern: Tavern) {
    yield* this.stage.popup(co, introPopup("applications"), tavern.uiWindow);
    yield* this.stage.popup(co, this.internPopup, tavern.uiWindow);
  }

  private *teachBottomStation(co: Coroutine) {
    if (co.isSkipping) return;
    const ui = this.story.ui;
    const station = this.stations.stations.find((item) => item.atShaft) ?? this.stations.stations[0];
    if (station === undefined) return;
    const launcher = this.stations.launcherOf(station);
    const tile = this.terrain.tile;
    const body = launcher.tiles;
    const stationBox = { x: body.x * tile, y: body.y * tile, w: body.w * tile, h: body.h * tile };
    const stationSpot = { x: (body.x + body.w / 2) * tile, y: (body.y + body.h / 2) * tile };

    yield* this.stage.offer(co, t("intro", "buttons.toStation"));
    yield* this.stage.glideTo(co, stationSpot, INTRO.camera.zoom.launcher, 1.2);
    if (co.isSkipping) return;

    const blockBuildings = co.take(this.buildings.restrictClicks("none"));
    const anyIs = (state: DwarfState) => this.roster.dwarfs.some((dwarf) => this.roster.stateOf(dwarf) === state);
    const ordered = () => this.roster.dwarfs.some((dwarf) => this.roster.stateOf(dwarf) !== "tavern");
    let explained = false;
    let orderedDone = false;

    ui.setChecklist({
      title: t("intro", "checklists.firstShift.title"),
      items: [
        { label: t("intro", "checklists.firstShift.order"), done: () => orderedDone || ordered() },
        { label: t("intro", "checklists.firstShift.launch"), done: () => anyIs("working") },
      ],
    });

    yield* guideUntil(co, this.story, {
      done: ordered,
      steps: [
        { when: () => !this.stations.isMenuOpen, hint: t("intro", "lines.clickStation"), worldSpotlight: stationBox },
        {
          when: () => !explained,
          once: (child) => {
            explained = true;
            return this.stage.popup(child, introPopup("stationIntro"));
          },
          worldSpotlight: stationBox,
        },
        {
          when: () => this.stations.selectedHours < INTRO.shiftHours,
          guides: [{ tag: "station:shiftPlus", message: t("intro", "lines.shift") }],
          worldSpotlight: stationBox,
        },
        {
          when: () => true,
          guides: [{ tag: "station:order", message: t("intro", "lines.orderIntern") }],
          worldSpotlight: stationBox,
        },
      ],
    });
    if (co.isSkipping) return;
    orderedDone = true;

    if (launcher.queue.length === 0 && !anyIs("working")) {
      ui.hint(t("intro", "lines.rideDwarf"));
      yield co.start((child) => this.stage.waitAtSpeed(child, 3, () => launcher.queue.length > 0 || anyIs("working")));
    }

    yield* guideUntil(co, this.story, {
      done: () => anyIs("working"),
      steps: [
        { when: () => this.gameMode.is("shoot"), hint: t("intro", "lines.aimShoot") },
        { when: () => this.stations.isMenuOpen, guides: [{ tag: "station:shoot", message: t("intro", "lines.pressShoot") }] },
        { when: () => true, hint: t("intro", "lines.clickStation") },
      ],
    });
    ui.clearChecklist();
    blockBuildings.release();
  }

  private *finishOutro(co: Coroutine) {
    if (co.isSkipping) return;
    const outro = INTRO.outro;
    const vcam = co.take(Camera.claim({ blend: 0, release: 0 }));
    const hudFade = showHud(true, outro.hudFadeMs);
    yield co.all([
      vcam.moveTo(this.wholeShaftTarget, { duration: outro.zoomOutSeconds, easing: "easeInOutSine" }),
      vcam.zoomTo(INTRO.camera.zoom.wholeShaft, { duration: outro.zoomOutSeconds, easing: "easeInOutSine" }),
      ...(hudFade ? [hudFade] : []),
    ]);
    this.placeCameraAtShaft();
    vcam.release(0);
    const name = yield* this.stage.directive(co, introDirective(this.playerStats.name));
    this.playerStats.name = name;
  }

  private *watchDwarfRide(co: Coroutine, launcher: { queue: readonly unknown[] }, caveSpot: Position2D) {
    if (co.isSkipping) return;
    const vcam = co.take(Camera.claim({ blend: 0, release: 0 }));
    const hqSpot = { x: this.hqDoor.x, y: this.cameraY };
    yield co.all([
      vcam.moveTo(hqSpot, { duration: 0.9, easing: "easeInOutSine" }),
      vcam.zoomTo(INTRO.camera.zoom.hqFollow, { duration: 0.9, easing: "easeInOutSine" }),
    ]);

    yield co.start((child) => this.followRidingDwarf(child, vcam, launcher));

    if (!co.isSkipping) {
      yield co.all([
        vcam.moveTo(caveSpot, { duration: 0.9, easing: "easeInOutSine" }),
        vcam.zoomTo(INTRO.camera.zoom.cave, { duration: 0.9, easing: "easeInOutSine" }),
      ]);
    }
    Camera.setPosition(caveSpot);
    Camera.setZoom(INTRO.camera.zoom.cave);
    Camera.snap();
    vcam.release(0);
  }

  private *followRidingDwarf(co: Coroutine, vcam: Vcam, launcher: { queue: readonly unknown[] }) {
    co.defer(() => vcam.stopFollow());
    let target = { x: vcam.view.center.x, y: vcam.view.center.y };
    vcam.follow(() => {
      const rider = this.roster.dwarfs.find((dwarf) => this.roster.stateOf(dwarf) === "travelling" && dwarf.getAlive());
      if (rider !== undefined) target = rider.transform.getRenderPosition();
      return target;
    }, 6);
    yield* this.stage.waitAtSpeed(
      co,
      3,
      () =>
        launcher.queue.length > 0 ||
        !this.roster.dwarfs.some((dwarf) => this.roster.stateOf(dwarf) === "travelling"),
    );
  }

  private *completeForSkip(co: Coroutine) {
    this.buildings.show(BuildingsID.headquarters, true);
    this.carveShaft(true);
    this.spawnShaft();
    if (this.terrain.world.shaftDepth === 0) {
      yield co.waitUntil(() => this.terrain.world.shaftDepth > 0);
    }
    this.stations.closeMenu();
    this.unlockTavernOutline();

    for (const station of [...this.stations.shaftLaunchers]) {
      this.launcherBuilt = true;
      this.stations.recall(station, true);
      this.stations.remove(station);
    }

    if (this.buildings.placeOf(BuildingsID.tavern) === undefined) {
      const place = this.tavernPlace ?? this.defaultTavernPlace();
      this.digCaveFor(place);
      if (!this.launcherBuilt) {
        this.buildings.store.pay(BUILD_ELEMENTS[BuildElementID.shaftLauncher].cost, FlowID.intro); // telemetry: flow reason
        this.launcherBuilt = true;
      }
      this.buildings.store.pay(BUILD_ELEMENTS[BuildElementID.tavern].cost, FlowID.intro); // telemetry: flow reason
      this.buildings.build(BuildingsID.tavern, place);
    }

    this.dismissPartyCrew();

    const actor = this.buildings.actorOf(BuildingsID.tavern);
    if (actor !== undefined && !actor.getAlive()) {
      yield co.waitUntil(() => actor.getAlive());
    }
    this.tavern()?.hireAll();
    if (this.playerStats.name.length === 0) this.playerStats.name = getRandomDwarfName();
    this.placeCameraAtShaft();
  }

  private dismissPartyCrew() {
    if (this.partyCrewDismissed) return;
    this.partyCrewDismissed = true;
    for (const dwarf of [...this.roster.dwarfs]) this.roster.dismiss(dwarf);
  }

  private defaultTavernPlace(): BuildingPlace {
    const world = this.terrain.world;
    const columns = shaftColumns(world);
    const height = BUILDINGS[BuildingsID.tavern].size.height;
    const half = Math.floor(height / 2);
    const minAnchorY = INTRO.crackedRows + 4 + half;
    const maxAnchorY = Math.max(minAnchorY, world.shaftDepth - (height - half));
    const idealY = Math.floor(STRUCTURES.shaft.startDepth / 2);
    const sides: ("left" | "right")[] = AxiomMath.randomBool() ? ["left", "right"] : ["right", "left"];
    const checkPad = Math.ceil(INTRO.niche.margin);

    let bestPlace: BuildingPlace | null = null;
    let bestOres = Infinity;
    let bestDist = Infinity;

    for (const side of sides) {
      const wallX = side === "left" ? columns.from - 1 : columns.to + 1;
      for (let anchorY = minAnchorY; anchorY <= maxAnchorY; anchorY += 2) {
        const place = buildingPlaceAt(world, BuildingsID.tavern, { x: wallX, y: anchorY });
        const ores = this.countOresInArea(place.base, checkPad, columns);
        const dist = Math.abs(anchorY - idealY);
        if (ores < bestOres || (ores === bestOres && dist < bestDist)) {
          bestOres = ores;
          bestDist = dist;
          bestPlace = place;
        }
      }
    }

    if (bestPlace !== null) return bestPlace;
    const fallbackWall = sides[0] === "left" ? columns.from - 1 : columns.to + 1;
    return buildingPlaceAt(world, BuildingsID.tavern, { x: fallbackWall, y: idealY });
  }

  private countOresInArea(base: Box, pad: number, columns: { from: number; to: number }) {
    const world = this.terrain.world;
    const area: Box = { x: base.x - pad, y: base.y - pad, w: base.w + pad * 2, h: base.h + pad * 2 };
    let count = 0;
    for (const tile of Grid.tilesIn(area)) {
      if (tile.x >= columns.from && tile.x <= columns.to) continue;
      const type = world.getType(tile.x, tile.y);
      if (type === BlocksID.coal || type === BlocksID.iron || type === BlocksID.fossils) count++;
    }
    return count;
  }

  private tavernNiche(base: Box, padExtra: number) {
    const columns = shaftColumns(this.terrain.world);
    const niche = INTRO.niche;
    const noise = new Noise(AxiomMath.randomInt(1, 1_000_000));
    const pad = Math.ceil(niche.margin) + padExtra;
    const area: Box = { x: base.x - pad, y: base.y - pad, w: base.w + pad * 2, h: base.h + pad * 2 };
    const contains = (gx: number, gy: number) => {
      if (gx >= columns.from && gx <= columns.to) return false;
      const x = gx + 0.5;
      const y = gy + 0.5;
      const outX = Math.max(base.x - x, 0, x - base.x - base.w);
      const outY = Math.max(base.y - y, 0, y - base.y - base.h);
      const out = Math.hypot(outX, outY);
      if (out <= 0) return true;
      const broad = AxiomMath.inverseLerp(-1, 1, noise.simplex2D(gx * niche.frequency, gy * niche.frequency));
      const fine = AxiomMath.inverseLerp(-1, 1, noise.simplex2D(gx * niche.detail + 137, gy * niche.detail + 271));
      const reach = niche.margin * (1 - niche.jag * (broad * 0.7 + fine * 0.3));
      return out <= reach;
    };
    return { area, columns, contains };
  }

  private digCaveFor(place: BuildingPlace) {
    const world = this.terrain.world;
    const niche = this.tavernNiche(place.base, 1);
    const tiles: Position2D[] = [];
    for (const tile of Grid.tilesIn(niche.area)) {
      if (!niche.contains(tile.x, tile.y)) continue;
      const type = world.getType(tile.x, tile.y);
      if (type === BlocksID.structure || type === BlocksID.void || type === BlocksID.obsidian) continue;
      this.terrain.place(tile.x, tile.y, BlocksID.air);
      tiles.push(tile);
    }
    this.discovery.revealTiles(tiles);
  }

  private lockTavernOutline(station: Station) {
    const world = this.terrain.world;
    const columns = shaftColumns(world);
    const body = this.stations.launcherOf(station).tiles;
    const side = station.shaftWall ?? "right";
    const wallX = side === "left" ? columns.from - 1 : columns.to + 1;
    const height = BUILDINGS[BuildingsID.tavern].size.height;
    const half = Math.floor(height / 2);
    const minAnchorY = INTRO.crackedRows + 4 + half;
    const maxAnchorY = world.shaftDepth - (height - half);
    const anchorY = AxiomMath.clamp(Math.floor(body.y + body.h / 2), minAnchorY, maxAnchorY);

    const place = buildingPlaceAt(world, BuildingsID.tavern, { x: wallX, y: anchorY });
    this.tavernPlace = place;
    const niche = this.tavernNiche(place.base, 2);

    for (const tile of Grid.tilesIn(niche.area)) {
      if (tile.x >= niche.columns.from && tile.x <= niche.columns.to) continue;
      if (niche.contains(tile.x, tile.y)) continue;
      let touchesCave = false;
      for (let dy = -1; dy <= 1 && !touchesCave; dy++) {
        for (let dx = -1; dx <= 1 && !touchesCave; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (niche.contains(tile.x + dx, tile.y + dy)) touchesCave = true;
        }
      }
      if (!touchesCave) continue;
      if (world.getType(tile.x, tile.y) === BlocksID.air) {
        this.terrain.place(tile.x, tile.y, BlocksID.stone);
        this.filledOutlineTiles.push(tile);
      }
      if (!this.terrain.canLock(tile.x, tile.y)) continue;
      this.terrain.setLocked(tile.x, tile.y, true, true);
      this.lockedTiles.push(tile);
    }
    this.buildMode.lockedShown = true;
  }

  private unlockTavernOutline() {
    for (const tile of this.lockedTiles) this.terrain.setLocked(tile.x, tile.y, false, true);
    this.lockedTiles.length = 0;
    for (const tile of this.filledOutlineTiles) this.terrain.place(tile.x, tile.y, BlocksID.air);
    this.filledOutlineTiles.length = 0;
    this.buildMode.lockedShown = false;
  }

  private isTavernCaveDug() {
    if (this.tavernPlace === undefined) return true;
    const world = this.terrain.world;
    for (const tile of Grid.tilesIn(this.tavernPlace.base)) {
      const type = world.getType(tile.x, tile.y);
      if (type === BlocksID.structure) continue;
      if (this.terrain.isSolid(tile.x, tile.y)) return false;
    }
    return true;
  }

  private tavernCaveProgress() {
    if (this.tavernPlace === undefined) return undefined;
    const world = this.terrain.world;
    let total = 0;
    let cleared = 0;
    for (const tile of Grid.tilesIn(this.tavernPlace.base)) {
      if (world.getType(tile.x, tile.y) === BlocksID.structure) continue;
      total++;
      if (!this.terrain.isSolid(tile.x, tile.y)) cleared++;
    }
    return { current: cleared, target: total };
  }

  private walkCam(vcam: Vcam) {
    return { vcam: vcam, cameraY: this.cameraY, stagger: INTRO.walk.stagger };
  }

  private topChargePositions(count: number): Position2D[] {
    const columns = shaftColumns(this.terrain.world);
    const tile = this.terrain.tile;
    const span = columns.to - columns.from + 1;
    const y = -SURFACE.ground - 26 * INTRO.blast.top.scale;
    const positions: Position2D[] = [];
    for (let index = 0; index < count; index++) {
      const gx = columns.from + ((index + 0.5) / count) * span;
      positions.push({ x: gx * tile, y: y });
    }
    return positions;
  }

  private splitAroundShaft(count: number, margin: number): number[] {
    const columns = shaftColumns(this.terrain.world);
    const tile = this.terrain.tile;
    const leftEdge = columns.from * tile - margin;
    const rightEdge = (columns.to + 1) * tile + margin;
    const rightCount = Math.ceil(count / 2);
    const leftCount = count - rightCount;
    const rightSide = [rightEdge, ...this.spreadTargets(rightEdge, rightCount - 1, 1)];
    const leftSide = leftCount > 0 ? [leftEdge, ...this.spreadTargets(leftEdge, leftCount - 1, -1)] : [];
    return [...rightSide, ...leftSide];
  }

  private crackShaftTop() {
    const world = this.terrain.world;
    const columns = shaftColumns(world);
    const looks = BACKGROUNDS[BackgroundsID.rock].looks;
    for (let gy = 0; gy < INTRO.crackedRows; gy++) {
      for (let gx = columns.from; gx <= columns.to; gx++) {
        if (world.getType(gx, gy) !== BlocksID.obsidian) continue;
        this.terrain.place(gx, gy, BlocksID.crackedObsidian);
        world.setBackground(gx, gy, BackgroundsID.rock, AxiomMath.randomInt(0, looks - 1));
      }
    }
    this.mapView.uploadBackgrounds();
  }

  private spawnAtGate(gateX: number, count: number) {
    const group: IntroDwarf[] = [];
    for (let index = 0; index < count; index++) {
      const jitterY = index === 0 ? 0 : AxiomMath.randomFloat(-INTRO.walk.stagger.yJitter, INTRO.walk.stagger.yJitter);
      group.push(this.stage.spawnDwarf({ x: gateX, y: this.dwarfY + jitterY }));
    }
    return group;
  }

  private spreadTargets(anchorX: number, count: number, direction: -1 | 1) {
    const targets: number[] = [];
    let cursor = anchorX;
    for (let index = 0; index < count; index++) {
      cursor += direction * AxiomMath.randomFloat(INTRO.walk.gap.min, INTRO.walk.gap.max);
      targets.push(cursor);
    }
    return targets;
  }

  private spawnCompanions(centerX: number) {
    const view = Camera.getViewBounds;
    const startX = Math.min(view.min.x - DWARF_LOOK.cell, centerX - INTRO.walk.startOffset);
    const positions = this.spreadTargets(startX, INTRO.companions, -1);
    return positions.map((x) => {
      const jitterY = AxiomMath.randomFloat(-INTRO.walk.stagger.yJitter, INTRO.walk.stagger.yJitter);
      return this.stage.spawnDwarf({ x: x, y: this.dwarfY + jitterY });
    });
  }

  private spawnPeasants(startX: number) {
    const positions = this.spreadTargets(startX, INTRO.peasants, -1);
    return positions.map((x) => {
      const jitterY = AxiomMath.randomFloat(-INTRO.walk.stagger.yJitter, INTRO.walk.stagger.yJitter);
      return this.stage.spawnDwarf({ x: x, y: this.dwarfY + jitterY });
    });
  }

  private spawnShaft() {
    if (this.shaftSpawned) return;
    this.shaftSpawned = true;
    this.story.scene.spawnActor(this.story.shaft);
  }

  private tavern() {
    const actor = this.buildings.actorOf(BuildingsID.tavern);
    return actor?.getComponent(Tavern);
  }

  private get internPopup(): StoryPopup {
    const intern = MAIN_TRAITS[MainTraitsID.intern];
    return {
      title: t("intro", "popups.applicant.title", { name: intern.name }),
      lines: [
        t("intro", "popups.applicant.intro", { name: intern.name }),
        intern.description,
        t("intro", "popups.applicant.stats", {
          speed: intern.speed,
          power: intern.power,
          hireCost: intern.hireCost,
          wage: intern.wage,
        }),
      ],
    };
  }

  private get shaftCenter(): Position2D {
    const columns = shaftColumns(this.terrain.world);
    const tile = this.terrain.tile;
    return { x: ((columns.from + columns.to + 1) / 2) * tile, y: this.dwarfY };
  }

  private get dwarfY() {
    return -SURFACE.ground - INTRO.hover - DWARF_LOOK.cell / 2;
  }

  private get cameraY() {
    return -SURFACE.ground - INTRO.camera.overGround;
  }

  private get hqBox(): Box {
    const place = this.buildings.placeOf(BuildingsID.headquarters);
    assert(place !== undefined, "Headquarters is not placed for the intro");
    return buildingSprite(BuildingsID.headquarters, place, this.terrain.tile).box;
  }

  private get hqDoor(): Position2D {
    const place = this.buildings.placeOf(BuildingsID.headquarters);
    assert(place !== undefined, "Headquarters is not placed for the intro");
    const door = buildingSprite(BuildingsID.headquarters, place, this.terrain.tile).door;
    assert(door !== undefined, "Headquarters has no door for the intro");
    return door;
  }

  private get wholeShaftTarget(): Position2D {
    return { x: this.shaftCenter.x, y: ((STRUCTURES.shaft.startDepth + 1) / 2) * this.terrain.tile };
  }

  private placeCameraAtShaft() {
    Camera.setPosition(this.wholeShaftTarget);
    Camera.setZoom(INTRO.camera.zoom.wholeShaft);
    Camera.snap();
  }

  private finish() {
    this.story.ui.clearChecklist();
    this.buildings.show(BuildingsID.headquarters, true);
    this.spawnShaft();
    if (this.gameMode.is("build")) this.buildMode.leave();
    this.unlockTavernOutline();
    this.vfx.spotlight(undefined);
    this.gameMode.unblock();
    this.placeCameraAtShaft();
    this.calendar.restrictClock(undefined);
    this.mapView.mistShown = true;
  }
}
