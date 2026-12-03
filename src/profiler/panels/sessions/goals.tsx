import Table from "../../blocks/table";
import { goalMoments } from "../../sessions/metrics";
import { sessionsStore } from "../../sessions/store";
import { stamp, WithSession } from "./common";

function span(from: number | null, to: number | null) {
  if (from === null || to === null) return "—";
  return stamp(to - from);
}

// unlocked → affordable is waiting for resources; affordable → done is the player not taking it
export default function SessionsGoalsPanel() {
  return (
    <WithSession>
      {(session) => (
        <div>
          <Table
            hug
            columns={[
              { label: "Goal" },
              { label: "Unlocked", align: "right" },
              { label: "Affordable", align: "right" },
              { label: "Done", align: "right" },
              { label: "Waiting", align: "right" },
              { label: "Delay", align: "right" },
            ]}
            rows={goalMoments(session, sessionsStore.axis()).map((goal) => [
              goal.goal,
              stamp(goal.unlocked),
              stamp(goal.affordable),
              stamp(goal.done),
              span(goal.unlocked, goal.affordable),
              span(goal.affordable, goal.done),
            ])}
            empty="no goal opened in this session"
          />
        </div>
      )}
    </WithSession>
  );
}
