import { For, Show, createMemo, createSignal, onCleanup } from "solid-js";

export interface ChartPoint {
  x: number;
  y: number;
}

export interface ChartSeries {
  name: string;
  color: string;
  points: ChartPoint[];
  // bars stack per x: positive ones up from zero, negative ones down
  kind?: "line" | "bar";
  dashed?: boolean;
}

export interface ChartMarker {
  x: number;
  label: string;
  color?: string;
}

export interface ChartBand {
  from: number;
  to: number;
  label: string;
  color: string;
}

const CHART = {
  // a fixed plot, so a panel fitting its content knows how big the chart is
  height: 220,
  minWidth: 480,
  pad: { left: 46, right: 10, top: 8, bottom: 20 },
  ticks: 5,
  // pixels around the cursor a marker or a point is picked from
  pick: 8,
  barGap: 2,
  // lines with fewer points get a dot on each, a lone point has no line to show it
  dotsBelow: 40,
  dot: 2.5,
  bandAlpha: 0.16,
};

interface Scale {
  x: (value: number) => number;
  y: (value: number) => number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

// a time chart: one y axis, lines and stacked bars over shaded bands and milestone markers,
// a crosshair with every series' value under the cursor
export default function Chart(props: {
  series: ChartSeries[];
  markers?: ChartMarker[];
  bands?: ChartBand[];
  xLabel: string;
  formatY?: (value: number) => string;
  formatX?: (value: number) => string;
  // width of a bar in x units
  barWidth?: number;
  empty?: string;
}) {
  const [size, setSize] = createSignal({ width: 0, height: 0 });
  const [hover, setHover] = createSignal<{ px: number; py: number } | null>(null);
  const formatY = (value: number) => (props.formatY ?? defaultFormat)(value);
  const formatX = (value: number) => (props.formatX ?? defaultFormat)(value);

  const stacks = createMemo(() => {
    const result = new Map<number, { up: number; down: number }>();
    for (const series of props.series) {
      if (series.kind !== "bar") continue;
      for (const point of series.points) {
        const stack = result.get(point.x) ?? { up: 0, down: 0 };
        result.set(point.x, stack);
        if (point.y >= 0) stack.up += point.y;
        else stack.down += point.y;
      }
    }
    return result;
  });

  const scale = createMemo<Scale | null>(() => {
    const xs: number[] = [];
    const ys: number[] = [0];
    for (const series of props.series)
      for (const point of series.points) {
        xs.push(point.x);
        if (series.kind !== "bar") ys.push(point.y);
      }
    for (const stack of stacks().values()) ys.push(stack.up, stack.down);
    for (const band of props.bands ?? []) xs.push(band.from, band.to);
    if (xs.length === 0) return null;
    const half = (props.barWidth ?? 0) / 2;
    const xMin = Math.min(...xs) - half;
    const xMax = Math.max(Math.max(...xs) + half, xMin + 1e-6);
    const range = niceRange(Math.min(...ys), Math.max(...ys));
    const width = size().width - CHART.pad.left - CHART.pad.right;
    const height = size().height - CHART.pad.top - CHART.pad.bottom;
    return {
      x: (value: number) => CHART.pad.left + ((value - xMin) / (xMax - xMin)) * width,
      y: (value: number) => CHART.pad.top + (1 - (value - range.min) / (range.max - range.min)) * height,
      xMin: xMin,
      xMax: xMax,
      yMin: range.min,
      yMax: range.max,
    };
  });

  const measure = (element: HTMLDivElement) => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    onCleanup(() => observer.disconnect());
  };

  const bars = createMemo(() => {
    const current = scale();
    if (!current) return [];
    const offsets = new Map<number, { up: number; down: number }>();
    const width = Math.max(1, current.x(current.xMin + (props.barWidth ?? 1)) - current.x(current.xMin) - CHART.barGap);
    const result: { x: number; y: number; width: number; height: number; color: string }[] = [];
    for (const series of props.series) {
      if (series.kind !== "bar") continue;
      for (const point of series.points) {
        if (point.y === 0) continue;
        const offset = offsets.get(point.x) ?? { up: 0, down: 0 };
        offsets.set(point.x, offset);
        const from = point.y > 0 ? offset.up : offset.down;
        const to = from + point.y;
        if (point.y > 0) offset.up = to;
        else offset.down = to;
        const top = current.y(Math.max(from, to));
        result.push({
          x: current.x(point.x) - width / 2,
          y: top,
          width: width,
          height: Math.max(1, current.y(Math.min(from, to)) - top - 1),
          color: series.color,
        });
      }
    }
    return result;
  });

  const cursor = createMemo(() => {
    const current = scale();
    const at = hover();
    if (!current || !at) return null;
    const value = current.xMin + ((at.px - CHART.pad.left) / (current.x(current.xMax) - CHART.pad.left)) * (current.xMax - current.xMin);
    const rows = props.series
      .map((series) => {
        const point = nearest(series.points, value);
        return point === undefined ? null : { name: series.name, color: series.color, point: point };
      })
      .filter((row) => row !== null);
    const xPoint = rows.length > 0 ? rows[0].point.x : value;
    const markers = (props.markers ?? []).filter((marker) => Math.abs(current.x(marker.x) - at.px) <= CHART.pick);
    const bands = (props.bands ?? []).filter((band) => value >= band.from && value <= band.to);
    return { px: current.x(xPoint), x: xPoint, rows: rows, markers: markers, bands: bands, flip: at.px > size().width / 2 };
  });

  return (
    <Show when={scale()} fallback={<div class="text-fg-dim">{props.empty ?? "no data"}</div>}>
      <div class="flex flex-col gap-1" style={{ "min-width": `${CHART.minWidth}px` }}>
        <Show when={props.series.length > 1}>
          <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-caption text-fg-dim">
            <For each={props.series}>
              {(series) => (
                <span class="flex items-center gap-1 whitespace-nowrap">
                  <span class="inline-block h-0.5 w-3 rounded" style={{ background: series.color }} />
                  {series.name}
                </span>
              )}
            </For>
          </div>
        </Show>
        <div ref={measure} class="relative" style={{ height: `${CHART.height}px` }}>
          <Show when={scale()}>
            {(current) => (
              <svg
                class="absolute inset-0"
                width={size().width}
                height={size().height}
                onPointerMove={(event) => setHover({ px: event.offsetX, py: event.offsetY })}
                onPointerLeave={() => setHover(null)}
              >
                <For each={props.bands ?? []}>
                  {(band) => (
                    <rect
                      x={current().x(band.from)}
                      y={CHART.pad.top}
                      width={Math.max(1, current().x(band.to) - current().x(band.from))}
                      height={size().height - CHART.pad.top - CHART.pad.bottom}
                      fill={band.color}
                      fill-opacity={CHART.bandAlpha}
                    />
                  )}
                </For>
                <For each={ticks(current().yMin, current().yMax)}>
                  {(tick) => (
                    <g>
                      <line
                        x1={CHART.pad.left}
                        x2={size().width - CHART.pad.right}
                        y1={current().y(tick)}
                        y2={current().y(tick)}
                        class="stroke-divider"
                        stroke-width={tick === 0 ? 1.5 : 1}
                      />
                      <text x={CHART.pad.left - 4} y={current().y(tick) + 3} text-anchor="end" class="fill-fg-dim text-caption">
                        {formatY(tick)}
                      </text>
                    </g>
                  )}
                </For>
                <For each={ticks(current().xMin, current().xMax)}>
                  {(tick) => (
                    <text x={current().x(tick)} y={size().height - 6} text-anchor="middle" class="fill-fg-dim text-caption">
                      {formatX(tick)}
                    </text>
                  )}
                </For>
                <text x={size().width - CHART.pad.right} y={size().height - 6} text-anchor="end" class="fill-fg-dim text-caption">
                  {props.xLabel}
                </text>
                <For each={props.markers ?? []}>
                  {(marker) => (
                    <line
                      x1={current().x(marker.x)}
                      x2={current().x(marker.x)}
                      y1={CHART.pad.top}
                      y2={size().height - CHART.pad.bottom}
                      stroke={marker.color ?? "var(--color-outline)"}
                      stroke-dasharray="3 3"
                    />
                  )}
                </For>
                <For each={bars()}>
                  {(bar) => <rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} rx="1" fill={bar.color} />}
                </For>
                <For each={props.series.filter((series) => series.kind !== "bar")}>
                  {(series) => (
                    <polyline
                      fill="none"
                      stroke={series.color}
                      stroke-width="2"
                      stroke-linejoin="round"
                      stroke-dasharray={series.dashed ? "5 3" : undefined}
                      points={series.points.map((point) => `${current().x(point.x).toFixed(1)},${current().y(point.y).toFixed(1)}`).join(" ")}
                    />
                  )}
                </For>
                <For each={props.series.filter((series) => series.kind !== "bar" && series.points.length < CHART.dotsBelow)}>
                  {(series) => (
                    <For each={series.points}>
                      {(point) => <circle cx={current().x(point.x)} cy={current().y(point.y)} r={CHART.dot} fill={series.color} />}
                    </For>
                  )}
                </For>
                <Show when={cursor()}>
                  {(at) => (
                    <line
                      x1={at().px}
                      x2={at().px}
                      y1={CHART.pad.top}
                      y2={size().height - CHART.pad.bottom}
                      class="stroke-fg-dim"
                      stroke-width="1"
                    />
                  )}
                </Show>
              </svg>
            )}
          </Show>
          <Show when={cursor()}>
            {(at) => (
              <div
                class="pointer-events-none absolute top-1 z-10 max-w-[60%] rounded border border-outline bg-panel px-2 py-1 text-caption shadow"
                style={at().flip ? { right: `${size().width - at().px + 8}px` } : { left: `${at().px + 8}px` }}
              >
                <div class="text-fg-dim">
                  {formatX(at().x)} {props.xLabel}
                </div>
                <For each={at().rows}>
                  {(row) => (
                    <div class="flex items-center gap-1.5 whitespace-nowrap">
                      <span class="inline-block size-2 rounded-sm" style={{ background: row.color }} />
                      <span class="text-fg-dim">{row.name}</span>
                      <span class="ml-auto pl-2 tabular-nums text-fg">{formatY(row.point.y)}</span>
                    </div>
                  )}
                </For>
                <For each={at().bands}>{(band) => <div class="text-fg-dim">{band.label}</div>}</For>
                <For each={at().markers}>{(marker) => <div class="text-fg">◆ {marker.label}</div>}</For>
              </div>
            )}
          </Show>
        </div>
      </div>
    </Show>
  );
}

function nearest(points: ChartPoint[], x: number) {
  let best: ChartPoint | undefined;
  for (const point of points) if (best === undefined || Math.abs(point.x - x) < Math.abs(best.x - x)) best = point;
  return best;
}

function niceStep(span: number) {
  const raw = span / CHART.ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  if (unit <= 1) return power;
  if (unit <= 2) return 2 * power;
  if (unit <= 5) return 5 * power;
  return 10 * power;
}

function niceRange(min: number, max: number) {
  if (max - min < 1e-9) return { min: min - 1, max: max + 1 };
  const step = niceStep(max - min);
  return { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step };
}

function ticks(min: number, max: number) {
  if (max - min < 1e-9) return [min];
  const step = niceStep(max - min);
  const result: number[] = [];
  for (let tick = Math.ceil(min / step) * step; tick <= max + step * 1e-6; tick += step) result.push(Math.round(tick / step) * step);
  return result;
}

function defaultFormat(value: number) {
  const size = Math.abs(value);
  if (size >= 1000) return `${Math.round(value / 100) / 10}k`;
  if (size >= 10) return `${Math.round(value)}`;
  return `${Math.round(value * 10) / 10}`;
}
