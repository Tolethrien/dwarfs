import Table from "../../blocks/table";
import { resourceUse, zoneUse } from "../../sessions/metrics";
import { Heading, number, percent, WithSession } from "./common";

// what piles up with nothing to spend it on, and what of the zone the balls actually took
export default function SessionsStocksPanel() {
  return (
    <WithSession>
      {(session) => (
        <div>
          <Heading>Resources over the session</Heading>
          <Table
            hug
            columns={[
              { label: "Resource" },
              { label: "In", align: "right" },
              { label: "Out", align: "right" },
              { label: "End", align: "right" },
              { label: "" },
            ]}
            rows={resourceUse(session).map((row) => [
              row.resource,
              number(row.income),
              number(row.spent),
              number(row.end),
              row.spent === 0 && row.income > 0 ? "never spent" : "",
            ])}
            empty="no flows recorded"
          />
          <Heading>Zone of {session.header.phase}</Heading>
          <Table
            hug
            columns={[
              { label: "Block" },
              { label: "In zone", align: "right" },
              { label: "Broken", align: "right" },
              { label: "Of zone", align: "right" },
              { label: "Of yield", align: "right" },
            ]}
            rows={zoneUse(session).map((row) => [
              row.block,
              `${row.start}`,
              `${row.mined}`,
              row.start > 0 ? percent(row.mined / row.start) : "—",
              percent(row.share),
            ])}
          />
        </div>
      )}
    </WithSession>
  );
}
