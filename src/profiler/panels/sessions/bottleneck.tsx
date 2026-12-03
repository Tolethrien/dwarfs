import Chart from "../../blocks/chart";
import Table from "../../blocks/table";
import { axisLabel, bottlenecks, goalHours } from "../../sessions/metrics";
import { seriesColor, sessionsStore } from "../../sessions/store";
import { Heading, markersOf, number, percent, WithSession } from "./common";

// the phase's directive goals: game hours each still is from affordable at the recent income;
// shaded where the directive lacks something, the tooltip names what
export default function SessionsBottleneckPanel() {
  const axis = sessionsStore.axis;
  return (
    <WithSession>
      {(session) => {
        const found = () => bottlenecks(session, axis());
        const shares = () => Object.entries(found().share).sort(([, first], [, second]) => second - first);
        return (
          <>
            <div>
              <Chart
                xLabel={axisLabel(axis())}
                formatY={(hours) => `${number(hours)} h`}
                series={[...goalHours(session, axis())].map(([goal, points], index) => ({
                  name: goal,
                  color: seriesColor(index),
                  points: points,
                }))}
                bands={found().bands.map((band) => ({ ...band, color: "var(--color-warn)" }))}
                markers={markersOf([session], axis())}
                empty="no directive goal open in this session"
              />
            </div>
            <Heading>Most lacking for the directive, share of the time</Heading>
            <Table
              hug
              columns={[{ label: "Resource" }, { label: "Time", align: "right" }]}
              rows={shares().map(([resource, share]) => [resource, percent(share)])}
              empty="no directive goal open"
            />
          </>
        );
      }}
    </WithSession>
  );
}
