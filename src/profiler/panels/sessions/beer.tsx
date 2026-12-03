import { Show } from "solid-js";
import Chart, { type ChartSeries } from "../../blocks/chart";
import StatStrip from "../../blocks/statStrip";
import { BEER_GROUPS, beerDays, daysWithoutSubsidy, type Session } from "../../sessions/metrics";
import { seriesColor, sessionsStore } from "../../sessions/store";
import { number, SESSION_TEXT } from "./common";

function oneSession(session: Session): ChartSeries[] {
  const days = beerDays(session);
  const groups: ChartSeries[] = BEER_GROUPS.map((group, index) => ({
    name: group,
    color: seriesColor(index),
    kind: "bar",
    points: days.map((day) => ({ x: day.day, y: day.groups[group] })),
  }));
  return [
    ...groups,
    { name: "balance", color: "var(--color-fg)", points: days.map((day) => ({ x: day.day, y: day.net })) },
    { name: "balance without subsidy", color: "var(--color-fg-dim)", dashed: true, points: days.map((day) => ({ x: day.day, y: day.withoutSubsidy })) },
  ];
}

// one session: where the beer came from and went, day by day; several: their daily balances
export default function SessionsBeerPanel() {
  const sessions = sessionsStore.sessions;
  const series = (): ChartSeries[] => {
    if (sessions().length === 1) return oneSession(sessions()[0]);
    return sessions().flatMap((session) => [
      { name: session.label, color: sessionsStore.colorOf(session), points: beerDays(session).map((day) => ({ x: day.day, y: day.net })) },
      {
        name: `${session.label} without subsidy`,
        color: sessionsStore.colorOf(session),
        dashed: true,
        points: beerDays(session).map((day) => ({ x: day.day, y: day.withoutSubsidy })),
      },
    ]);
  };
  return (
    <div class="flex flex-col gap-1">
      <Show when={sessions().length > 0}>
        <StatStrip
          stats={sessions().map((session) => {
            const days = daysWithoutSubsidy(session);
            return {
              label: `${session.label}: days without subsidy`,
              value: days === null ? "grows anyway" : number(days),
            };
          })}
        />
      </Show>
      <Chart xLabel="day" series={series()} barWidth={0.7} formatX={(day) => `${Math.round(day)}`} empty={SESSION_TEXT.noSession} />
    </div>
  );
}
