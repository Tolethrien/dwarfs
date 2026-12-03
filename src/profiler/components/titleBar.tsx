import Graph from "../blocks/graph";
import { useRefreshRate } from "../hooks/useRefreshRate";
import { HISTORY_SAMPLES, performanceData } from "../data";
import { auroraStore } from "../aurora/store";
import { METRIC_KEYS } from "@/core/debugger/modules/aurora/keys";
import { createSignal, onCleanup } from "solid-js";
import { sessionsStore } from "../sessions/store";

function Metric(props: { label: string; value: string }) {
  return (
    <div class="flex items-baseline gap-1">
      <span class="text-caption uppercase tracking-[0.1em] text-fg-dim">
        {props.label}
      </span>
      <span class="min-w-[5ch] text-body tabular-nums">{props.value}</span>
    </div>
  );
}

function RecordButton() {
  const state = sessionsStore.recordState;
  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 1000);
  onCleanup(() => clearInterval(timer));
  const elapsed = () => {
    const since = state().since ?? now();
    const seconds = Math.max(0, Math.floor((now() - since) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  };
  return (
    <button
      type="button"
      class="ml-auto flex cursor-pointer items-center gap-1.5 rounded border border-divider px-2 text-body tabular-nums text-fg-dim hover:text-fg [-webkit-app-region:no-drag]"
      title={state().recording ? `recording to ${state().file}, click to stop` : "record the session to .MisaRecords"}
      onClick={() => (state().recording ? sessionsStore.stop() : sessionsStore.start())}
    >
      <span classList={{ "text-error": state().recording }}>{state().recording ? "■" : "●"}</span>
      {state().recording ? `REC ${elapsed()}` : "Record"}
    </button>
  );
}

export default function TitleBar() {
  const refreshRate = useRefreshRate();
  const latestPerformance = performanceData.latest;
  const gpuTime = () => auroraStore.stats(METRIC_KEYS.gpuSpan)?.median;
  const live = performanceData.live;

  return (
    <header
      class="flex h-titlebar shrink-0 select-none items-center gap-4 bg-titlebar pl-3 [-webkit-app-region:drag]"
      style={{ width: "env(titlebar-area-width, 100%)" }}
    >
      <span class="text-body font-bold uppercase tracking-[0.12em] text-fg">
        Misa Profiler
      </span>
      <div
        class="flex items-center gap-4 transition-opacity duration-150"
        classList={{ "opacity-40": !live() }}
      >
        <Graph
          width={72}
          height={20}
          frame
          capacity={HISTORY_SAMPLES}
          min={0}
          max={refreshRate() * 1.2}
          series={[
            {
              values: performanceData.history().map((snapshot) => snapshot.fps),
              color: "var(--color-live)",
              fill: true,
            },
          ]}
        />
        <Metric
          label="FPS"
          value={latestPerformance()?.fps.toFixed(0) ?? "—"}
        />
        <Metric
          label="1% low"
          value={latestPerformance()?.onePercentLow.toFixed(0) ?? "—"}
        />
        <Metric
          label="CPU"
          value={
            latestPerformance()
              ? `${latestPerformance()!.cpuTimeMs.toFixed(2)} ms`
              : "—"
          }
        />
        <Metric
          label="GPU"
          value={
            auroraStore.live() && gpuTime() !== undefined
              ? `${gpuTime()!.toFixed(2)} ms`
              : "—"
          }
        />
      </div>
      <RecordButton />
    </header>
  );
}
