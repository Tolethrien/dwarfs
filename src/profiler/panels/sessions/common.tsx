import { For, Show, type JSX } from "solid-js";
import type { ChartMarker } from "../../blocks/chart";
import { milestones, type Axis, type Session } from "../../sessions/metrics";
import { sessionsStore } from "../../sessions/store";

export const SESSION_TEXT = {
  noSession: "pick a recording under Recordings in the bar above",
  control: "rounded border border-divider bg-window px-1 text-body text-fg",
};

export function percent(value: number) {
  return `${Math.round(value * 1000) / 10}%`;
}

export function number(value: number, digits = 1) {
  const scale = 10 ** digits;
  return `${Math.round(value * scale) / scale}`;
}

export function stamp(value: number | null) {
  return value === null ? "—" : number(value);
}

// milestones of every selected session, in its color when there are several
export function markersOf(sessions: Session[], axis: Axis): ChartMarker[] {
  return sessions.flatMap((session) =>
    milestones(session, axis).map((marker) => ({
      ...marker,
      label: sessions.length > 1 ? `${session.label}: ${marker.label}` : marker.label,
      color: sessions.length > 1 ? sessionsStore.colorOf(session) : undefined,
    })),
  );
}

export function WithSession(props: { children: (session: Session) => JSX.Element }) {
  return (
    <Show when={sessionsStore.primary()} fallback={<div class="text-fg-dim">{SESSION_TEXT.noSession}</div>}>
      {(session) => (
        <div class="flex flex-col gap-1">
          <Show when={sessionsStore.sessions().length > 1}>
            <div class="text-caption text-fg-dim">showing {session().label}, the first selected</div>
          </Show>
          {props.children(session())}
        </div>
      )}
    </Show>
  );
}

export function Picker<Value extends string>(props: {
  value: Value;
  options: readonly Value[];
  label?: (value: Value) => string;
  onChange: (value: Value) => void;
}) {
  return (
    <select class={SESSION_TEXT.control} value={props.value} onChange={(event) => props.onChange(event.currentTarget.value as Value)}>
      <For each={props.options}>{(option) => <option value={option}>{props.label?.(option) ?? option}</option>}</For>
    </select>
  );
}

export function Heading(props: { children: JSX.Element }) {
  return <div class="mt-1 text-caption uppercase tracking-[0.1em] text-fg-dim">{props.children}</div>;
}
