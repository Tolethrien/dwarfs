import PragmaActor from "@pragma/actor";
import { boxShape } from "../build/space";
import BuildFootprint from "../components/structures/buildFootprint";
import BuildingLook from "../components/buildings/buildingLook";
import Lamp from "../components/common/lamp";
import Revealer from "../components/common/revealer";
import Tavern from "../components/buildings/tavern";
import Market from "../components/buildings/market";
import Smelter from "../components/buildings/smelter";
import Headquarters from "../components/buildings/headquarters";
import Agh from "../components/buildings/agh";
import Storage from "../components/common/storage";
import { BUILDINGS, BuildingsID } from "../content/structures";
import type { BuildingPlace } from "../world/buildingShape";
import type { Saveable, SaveIn, SaveOut } from "../save/saveFile";

interface BuildingProps {
  id: BuildingsID;
  place: BuildingPlace;
  position: Position2D;
  // a loaded building's own part: its kind's component reads it
  saved?: SaveIn;
}

export default class Building extends PragmaActor {
  public readonly id: BuildingsID;
  private readonly state: Saveable | undefined;
  constructor(props: BuildingProps) {
    super();
    this.id = props.id;
    this.transform.teleport(props.position.x, props.position.y);
    this.addComponent(BuildFootprint, {
      shape: boxShape(props.place.reserve),
      showReserve: props.place.mode === "surface" ? undefined : props.place.reserve,
    });
    this.addComponent(BuildingLook, { id: props.id, place: props.place });
    this.addComponent(Lamp, { light: BUILDINGS[props.id].light });
    this.addComponent(Revealer, { radius: BUILDINGS[props.id].reveal });
    const saved = { saved: props.saved };
    switch (props.id) {
      case BuildingsID.tavern:
        this.state = this.addComponent(Tavern, saved);
        break;
      case BuildingsID.market:
        this.addComponent(Market);
        break;
      case BuildingsID.smelter:
        this.state = this.addComponent(Smelter, saved);
        break;
      case BuildingsID.headquarters:
        this.addComponent(Storage, { camp: true });
        this.state = this.addComponent(Headquarters, saved);
        break;
      case BuildingsID.agh:
        this.state = this.addComponent(Agh, saved);
        break;
    }
  }

  public save(out: SaveOut) {
    this.state?.save(out);
  }
}
