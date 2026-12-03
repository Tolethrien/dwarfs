import { For, Show } from "solid-js";
import Dropdown, { DropdownCheck, DropdownHint } from "../../blocks/dropdown";
import { axisLabel, type Axis } from "../../sessions/metrics";
import { sessionsStore } from "../../sessions/store";
import { Picker, SESSION_TEXT } from "./common";

const BAR = {
  axes: ["game", "nominal"] as Axis[],
  button: "shrink-0 cursor-pointer rounded border border-divider px-1.5 text-body hover:text-fg",
};

function kilobytes(size: number) {
  return `${Math.max(1, Math.round(size / 1024))} kB`;
}

// the Sessions tab's part of the layout bar: which recordings and balance the panels show, and recording
export default function SessionsBar() {
  const recordings = () => sessionsStore.files().filter((file) => file.kind === "session");
  const balances = () => sessionsStore.files().filter((file) => file.kind === "balance");
  const loaded = (name: string) => sessionsStore.sessions().find((session) => session.name === name);

  return (
    <div class="flex items-center gap-2 text-body">
      <Show when={sessionsStore.error()}>
        {(error) => (
          <span class="max-w-60 truncate text-error" title={error()}>
            {error()}
          </span>
        )}
      </Show>
      <Dropdown label={`Recordings (${sessionsStore.sessions().length})`} align="right" highlighted={sessionsStore.sessions().length > 0}>
        <Show when={recordings().length > 0} fallback={<DropdownHint>none yet in .MisaRecords</DropdownHint>}>
          <For each={recordings()}>
            {(file) => (
              <DropdownCheck checked={sessionsStore.isSelected(file.name)} onClick={() => sessionsStore.toggleSession(file.name)} trailing={kilobytes(file.size)}>
                <span class="flex items-center gap-1.5">
                  <span
                    class="inline-block size-2.5 shrink-0 rounded-sm"
                    style={{ background: loaded(file.name) ? sessionsStore.colorOf(loaded(file.name)!) : "transparent" }}
                  />
                  {loaded(file.name)?.label ?? file.name}
                </span>
              </DropdownCheck>
            )}
          </For>
        </Show>
      </Dropdown>
      <Dropdown label="Balance" align="right" closeOnClick highlighted={sessionsStore.balance() !== null}>
        <Show when={balances().length > 0} fallback={<DropdownHint>none yet: Game › Tools › Phase balance</DropdownHint>}>
          <For each={balances()}>
            {(file) => (
              <DropdownCheck checked={sessionsStore.balanceName() === file.name} onClick={() => sessionsStore.toggleBalance(file.name)}>
                {file.name}
              </DropdownCheck>
            )}
          </For>
        </Show>
      </Dropdown>
      <Picker value={sessionsStore.axis()} options={BAR.axes} label={axisLabel} onChange={sessionsStore.setAxis} />
      <input
        class={SESSION_TEXT.control + " w-40"}
        placeholder="note for the next recording"
        value={sessionsStore.note()}
        onInput={(event) => sessionsStore.setNote(event.currentTarget.value)}
      />
      <button
        type="button"
        class={BAR.button}
        classList={{ "text-error": sessionsStore.recordState().recording }}
        onClick={() => (sessionsStore.recordState().recording ? sessionsStore.stop() : sessionsStore.start())}
      >
        {sessionsStore.recordState().recording ? "■ Stop" : "● Record"}
      </button>
      <button type="button" class={BAR.button} title="read .MisaRecords again" onClick={() => sessionsStore.refresh()}>
        ⟳
      </button>
    </div>
  );
}
