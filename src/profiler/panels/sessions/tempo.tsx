import { createSignal } from "solid-js";
import Chart from "../../blocks/chart";
import StatStrip from "../../blocks/statStrip";
import Table from "../../blocks/table";
import { axisLabel, decisionsPerHour, goalsOpenSeries, phaseLength, quietStretches } from "../../sessions/metrics";
import { sessionsStore } from "../../sessions/store";
import { Heading, markersOf, number, Picker, WithSession } from "./common";

const TEMPO = {
  measures: ["decisions", "open goals"] as const,
  quietRows: 8,
};

type Measure = (typeof TEMPO.measures)[number];

export default function SessionsTempoPanel() {
  const [measure, setMeasure] = createSignal<Measure>("decisions");
  const axis = sessionsStore.axis;
  return (
    <WithSession>
      {(primary) => {
        const quiet = () => quietStretches(primary, axis());
        return (
          <>
            <StatStrip
              stats={sessionsStore.sessions().map((session) => {
                const length = phaseLength(session);
                const target = length.target === null ? "" : ` (aim ${length.target})`;
                return {
                  label: `${session.label}: ${length.phase}${length.reached ? "" : " so far"}`,
                  value: `${number(length.minutes)} min${target}`,
                };
              })}
            />
            <div class="flex items-center gap-1.5 text-fg-dim">
              <Picker value={measure()} options={TEMPO.measures} onChange={setMeasure} />
              {measure() === "decisions" ? "per game hour, shaded: quiet stretches" : "goals open and affordable, not done"}
            </div>
            <div>
              <Chart
                xLabel={axisLabel(axis())}
                series={sessionsStore.sessions().map((session) => ({
                  name: session.label,
                  color: sessionsStore.colorOf(session),
                  points: measure() === "decisions" ? decisionsPerHour(session, axis()) : goalsOpenSeries(session, axis()),
                }))}
                bands={quiet().map((band) => ({ ...band, color: "var(--color-warn)" }))}
                markers={markersOf(sessionsStore.sessions(), axis())}
              />
            </div>
            <Heading>Longest quiet stretches</Heading>
            <Table
              hug
              columns={[{ label: "From", align: "right" }, { label: "To", align: "right" }, { label: "Game hours", align: "right" }]}
              rows={[...quiet()]
                .sort((first, second) => second.hours - first.hours)
                .slice(0, TEMPO.quietRows)
                .map((band) => [number(band.from), number(band.to), number(band.hours)])}
              empty="no stretch without a decision"
            />
          </>
        );
      }}
    </WithSession>
  );
}
