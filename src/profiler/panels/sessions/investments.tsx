import Table from "../../blocks/table";
import {
  bodyReturns,
  buildSpending,
  classReturns,
  researchReturns,
  smelterShares,
  stationShares,
  type Session,
} from "../../sessions/metrics";
import { Heading, number, percent, WithSession } from "./common";

const INVEST = {
  palisades: ["palisade", "metalPalisade"],
};

function sharesText(shares: Record<string, number>) {
  return Object.entries(shares)
    .sort(([, first], [, second]) => second - first)
    .map(([state, share]) => `${state} ${percent(share)}`)
    .join(", ");
}

function ratio(value: number, cost: number) {
  return cost > 0 ? `${number(value / cost, 2)}×` : "—";
}

function Investments(props: { session: Session }) {
  const palisadeCost = () => {
    const spent = buildSpending(props.session);
    return INVEST.palisades.reduce((total, name) => total + (spent[name] ?? 0), 0);
  };
  const bodies = () => bodyReturns(props.session);
  return (
    <div>
      <Heading>Dwarfs by class, worth in beer</Heading>
      <Table
        hug
        columns={[
          { label: "Class" },
          { label: "Shifts", align: "right" },
          { label: "Cost/shift", align: "right" },
          { label: "Yield/shift", align: "right" },
          { label: "Return", align: "right" },
        ]}
        rows={classReturns(props.session).map((row) => [
          row.class,
          `${row.shifts}`,
          number(row.cost / row.shifts),
          number(row.value / row.shifts),
          ratio(row.value, row.cost),
        ])}
        empty="no ball landed"
      />
      <Heading>AGH research, mined beer per game hour</Heading>
      <Table
        hug
        columns={[{ label: "Research" }, { label: "Before", align: "right" }, { label: "After", align: "right" }]}
        rows={researchReturns(props.session).map((row) => [row.upgrade, number(row.before), number(row.after)])}
        empty="nothing researched"
      />
      <Heading>Bounces off bodies, palisades cost {number(palisadeCost())} beer</Heading>
      <Table
        hug
        columns={[
          { label: "Body" },
          { label: "Bounces", align: "right" },
          { label: "Blocks after", align: "right" },
          { label: "Worth", align: "right" },
        ]}
        rows={bodies().map((row) => [row.kind, `${row.hits}`, `${row.blocks}`, number(row.value)])}
        empty="no ball bounced off a body"
      />
      <Heading>Smelter</Heading>
      <div class="text-fg-dim">{sharesText(smelterShares(props.session)) || "no smelter"}</div>
      <Heading>Stations</Heading>
      <Table
        hug
        columns={[{ label: "Station" }, { label: "Time by state" }]}
        rows={stationShares(props.session).map((row) => [row.station, sharesText(row.shares)])}
        empty="no stations"
      />
    </div>
  );
}

export default function SessionsInvestmentsPanel() {
  return <WithSession>{(session) => <Investments session={session} />}</WithSession>;
}
