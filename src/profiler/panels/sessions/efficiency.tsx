import { createSignal } from "solid-js";
import Chart from "../../blocks/chart";
import { axisLabel, EFFICIENCY, efficiencySeries, METRICS, type EfficiencyMetric } from "../../sessions/metrics";
import { sessionsStore } from "../../sessions/store";
import { markersOf, Picker } from "./common";

const METRIC_IDS = Object.keys(EFFICIENCY) as EfficiencyMetric[];

// the first playtests' worry: as the zone empties the balls fly further for less
export default function SessionsEfficiencyPanel() {
  const [metric, setMetric] = createSignal<EfficiencyMetric>("yield");
  const axis = sessionsStore.axis;
  return (
    <div class="flex flex-col gap-1">
      <div class="flex items-center gap-1.5 text-fg-dim">
        <Picker value={metric()} options={METRIC_IDS} label={(id) => EFFICIENCY[id].title} onChange={setMetric} />
        {EFFICIENCY[metric()].unit}, balls landed per {METRICS.bucket[axis()]} {axisLabel(axis())}
      </div>
      <Chart
        xLabel={axisLabel(axis())}
        series={sessionsStore.sessions().map((session) => ({
          name: session.label,
          color: sessionsStore.colorOf(session),
          points: efficiencySeries(session, metric(), axis()),
        }))}
        markers={markersOf(sessionsStore.sessions(), axis())}
        empty="no balls landed in the selected sessions"
      />
    </div>
  );
}
