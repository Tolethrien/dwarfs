import { Show } from "solid-js";
import StatStrip from "../../blocks/statStrip";
import Table from "../../blocks/table";
import type { BalanceReport } from "@/core/debugger/modules/record/report";
import { balanceVerdict, median, METRICS, optionalFits } from "../../sessions/metrics";
import { sessionsStore } from "../../sessions/store";
import { Heading, number } from "./common";

const VERDICT_TEXT = {
  blocked: "blocked on a seed",
  plenty: `over ${METRICS.plenty}× the need`,
  ok: "",
  unneeded: "not needed",
};

function amountsText(amounts: Record<string, number>) {
  return Object.entries(amounts)
    .map(([resource, amount]) => `${number(amount)} ${resource}`)
    .join(", ");
}

function Report(props: { report: BalanceReport }) {
  const beer = () => props.report.beer;
  const end = () => {
    const session = sessionsStore.primary();
    return session?.samples[session.samples.length - 1]?.stock;
  };
  return (
    <div>
      <div class="text-fg-dim">
        {props.report.phase} on {props.report.seeds.length} seeds; the directive needs {amountsText(props.report.required) || "nothing mined"}
      </div>
      <Table
        hug
        columns={[
          { label: "Resource" },
          { label: "Worst", align: "right" },
          { label: "Median", align: "right" },
          { label: "Best", align: "right" },
          { label: "Needed", align: "right" },
          { label: "Supply/need", align: "right" },
          { label: "Session end", align: "right" },
          { label: "" },
        ]}
        rows={Object.entries(props.report.resources).map(([resource, entry]) => [
          resource,
          number(Math.min(...entry.supply), 0),
          number(median(entry.supply), 0),
          number(Math.max(...entry.supply), 0),
          number(entry.required, 0),
          entry.required > 0 ? `${number(median(entry.supply) / entry.required)}×` : "—",
          end() ? number(end()![resource] ?? 0, 0) : "—",
          VERDICT_TEXT[balanceVerdict(entry.supply, entry.required)],
        ])}
      />
      <Heading>Beer over {number(beer().days)} game days</Heading>
      <StatStrip
        stats={[
          { label: "start", value: number(beer().start, 0) },
          { label: "subsidy", value: number(beer().subsidy, 0) },
          { label: "stone sale", value: number(beer().stoneSale, 0) },
          { label: "directive reward", value: number(beer().reward, 0) },
          { label: "directive costs", value: number(beer().required, 0) },
        ]}
      />
      <Heading>Optional builds, in what the mine gives</Heading>
      <Table
        hug
        columns={[{ label: "Build" }, { label: "Cost" }, { label: "Fits in surplus", align: "right" }]}
        rows={props.report.optional.map((build) => {
          const fits = optionalFits(props.report, build.cost);
          return [
            build.once ? build.name : `${build.name} (each)`,
            amountsText(build.cost),
            fits === Infinity ? "beer only" : `${fits}`,
          ];
        })}
      />
    </div>
  );
}

export default function SessionsBalancePanel() {
  return (
    <Show when={sessionsStore.balance()} fallback={<div class="text-fg-dim">pick a phase balance under Balance in the bar above</div>}>
      {(report) => <Report report={report()} />}
    </Show>
  );
}
