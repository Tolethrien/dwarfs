import { createSignal } from "solid-js";
import Chart from "../../blocks/chart";
import { axisLabel, resourcesOf, stockSeries } from "../../sessions/metrics";
import { sessionsStore } from "../../sessions/store";
import { markersOf, Picker, SESSION_TEXT } from "./common";

export default function SessionsStockPanel() {
  const [resource, setResource] = createSignal("beer");
  const axis = sessionsStore.axis;
  return (
    <div class="flex flex-col gap-1">
      <Picker value={resource()} options={resourcesOf(sessionsStore.sessions())} onChange={setResource} />
      <Chart
        xLabel={axisLabel(axis())}
        series={sessionsStore.sessions().map((session) => ({
          name: session.label,
          color: sessionsStore.colorOf(session),
          points: stockSeries(session, resource(), axis()),
        }))}
        markers={markersOf(sessionsStore.sessions(), axis())}
        empty={SESSION_TEXT.noSession}
      />
    </div>
  );
}
