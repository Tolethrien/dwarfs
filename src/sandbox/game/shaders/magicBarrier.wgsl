// translucent dwarven runic barrier blocks with 16 distinct wandering runes; after globals.wgsl
// in.params: x time (s), y dissolve (0 intact .. 1+ burned away), z pulse (0..1 local hit/entry surge),
// w edge bitmask (bits 0..3 outer T/R/B/L, bits 4..7 inner T/R/B/L)

fn barrierHash(p: vec2f) -> f32 {
  let h = dot(p, vec2f(127.1, 311.7));
  return fract(sin(h) * 43758.5453123);
}

fn barrierNoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = barrierHash(i);
  let b = barrierHash(i + vec2f(1.0, 0.0));
  let c = barrierHash(i + vec2f(0.0, 1.0));
  let d = barrierHash(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn barrierFbm(p: vec2f) -> f32 {
  var value = 0.0;
  var amp = 0.56;
  var pos = p;
  for (var i = 0; i < 3; i = i + 1) {
    value = value + barrierNoise(pos) * amp;
    pos = pos * 2.07 + vec2f(17.3, 31.7);
    amp = amp * 0.5;
  }
  return clamp(value, 0.0, 1.0);
}

fn sdSegment(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h);
}

// 16 distinct Elder Futhark / dwarven runes inside [-0.5, 0.5]^2
fn runeSdf(p: vec2f, seed: f32) -> f32 {
  let id = u32(floor(seed * 16.0)) & 15u;
  var d = 1.0;

  switch (id) {
    case 0u: { // Fehu
      d = min(d, sdSegment(p, vec2f(-0.18, -0.32), vec2f(-0.18, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.18, -0.06), vec2f(0.22, -0.30)));
      d = min(d, sdSegment(p, vec2f(-0.18, 0.14), vec2f(0.18, -0.06)));
    }
    case 1u: { // Uruz
      d = min(d, sdSegment(p, vec2f(-0.20, -0.30), vec2f(-0.20, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.20, -0.30), vec2f(0.20, -0.08)));
      d = min(d, sdSegment(p, vec2f(0.20, -0.08), vec2f(0.20, 0.32)));
    }
    case 2u: { // Thurisaz
      d = min(d, sdSegment(p, vec2f(-0.16, -0.32), vec2f(-0.16, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.16, -0.18), vec2f(0.20, 0.0)));
      d = min(d, sdSegment(p, vec2f(0.20, 0.0), vec2f(-0.16, 0.18)));
    }
    case 3u: { // Ansuz
      d = min(d, sdSegment(p, vec2f(-0.18, -0.32), vec2f(-0.18, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.18, -0.30), vec2f(0.20, -0.10)));
      d = min(d, sdSegment(p, vec2f(-0.18, -0.06), vec2f(0.20, 0.14)));
    }
    case 4u: { // Raidho
      d = min(d, sdSegment(p, vec2f(-0.18, -0.32), vec2f(-0.18, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.18, -0.32), vec2f(0.18, -0.14)));
      d = min(d, sdSegment(p, vec2f(0.18, -0.14), vec2f(-0.18, 0.02)));
      d = min(d, sdSegment(p, vec2f(-0.18, 0.02), vec2f(0.20, 0.32)));
    }
    case 5u: { // Kenaz
      d = min(d, sdSegment(p, vec2f(0.18, -0.28), vec2f(-0.18, 0.0)));
      d = min(d, sdSegment(p, vec2f(-0.18, 0.0), vec2f(0.18, 0.28)));
    }
    case 6u: { // Gebo
      d = min(d, sdSegment(p, vec2f(-0.22, -0.28), vec2f(0.22, 0.28)));
      d = min(d, sdSegment(p, vec2f(0.22, -0.28), vec2f(-0.22, 0.28)));
    }
    case 7u: { // Hagalaz
      d = min(d, sdSegment(p, vec2f(-0.20, -0.32), vec2f(-0.20, 0.32)));
      d = min(d, sdSegment(p, vec2f(0.20, -0.32), vec2f(0.20, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.20, -0.14), vec2f(0.20, 0.14)));
    }
    case 8u: { // Algiz
      d = min(d, sdSegment(p, vec2f(0.0, -0.32), vec2f(0.0, 0.32)));
      d = min(d, sdSegment(p, vec2f(0.0, -0.02), vec2f(-0.24, -0.30)));
      d = min(d, sdSegment(p, vec2f(0.0, -0.02), vec2f(0.24, -0.30)));
    }
    case 9u: { // Sowilo
      d = min(d, sdSegment(p, vec2f(-0.16, -0.32), vec2f(-0.16, 0.0)));
      d = min(d, sdSegment(p, vec2f(-0.16, 0.0), vec2f(0.16, -0.04)));
      d = min(d, sdSegment(p, vec2f(0.16, -0.04), vec2f(0.16, 0.32)));
    }
    case 10u: { // Tiwaz
      d = min(d, sdSegment(p, vec2f(0.0, -0.32), vec2f(0.0, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.22, -0.10), vec2f(0.0, -0.32)));
      d = min(d, sdSegment(p, vec2f(0.22, -0.10), vec2f(0.0, -0.32)));
    }
    case 11u: { // Berkano
      d = min(d, sdSegment(p, vec2f(-0.18, -0.32), vec2f(-0.18, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.18, -0.32), vec2f(0.16, -0.16)));
      d = min(d, sdSegment(p, vec2f(0.16, -0.16), vec2f(-0.18, 0.0)));
      d = min(d, sdSegment(p, vec2f(-0.18, 0.0), vec2f(0.18, 0.16)));
      d = min(d, sdSegment(p, vec2f(0.18, 0.16), vec2f(-0.18, 0.32)));
    }
    case 12u: { // Ehwaz
      d = min(d, sdSegment(p, vec2f(-0.22, -0.32), vec2f(-0.22, 0.32)));
      d = min(d, sdSegment(p, vec2f(0.22, -0.32), vec2f(0.22, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.22, -0.30), vec2f(0.0, -0.04)));
      d = min(d, sdSegment(p, vec2f(0.0, -0.04), vec2f(0.22, -0.30)));
    }
    case 13u: { // Laguz
      d = min(d, sdSegment(p, vec2f(-0.14, -0.32), vec2f(-0.14, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.14, -0.32), vec2f(0.20, -0.04)));
    }
    case 14u: { // Ingwaz
      d = min(d, sdSegment(p, vec2f(0.0, -0.26), vec2f(0.22, 0.0)));
      d = min(d, sdSegment(p, vec2f(0.22, 0.0), vec2f(0.0, 0.26)));
      d = min(d, sdSegment(p, vec2f(0.0, 0.26), vec2f(-0.22, 0.0)));
      d = min(d, sdSegment(p, vec2f(-0.22, 0.0), vec2f(0.0, -0.26)));
    }
    default: { // Othala
      d = min(d, sdSegment(p, vec2f(0.0, -0.32), vec2f(0.20, -0.08)));
      d = min(d, sdSegment(p, vec2f(0.0, -0.32), vec2f(-0.20, -0.08)));
      d = min(d, sdSegment(p, vec2f(0.20, -0.08), vec2f(-0.20, 0.32)));
      d = min(d, sdSegment(p, vec2f(-0.20, -0.08), vec2f(0.20, 0.32)));
    }
  }
  return d;
}

// dwarven mine palette: forged gold, lantern amber, warm ivory, soul-lantern blue, copper ember
fn runePalette(t: f32) -> vec3f {
  if (t < 0.24) {
    return vec3f(1.0, 0.78, 0.28);
  }
  if (t < 0.48) {
    return vec3f(1.0, 0.54, 0.18);
  }
  if (t < 0.68) {
    return vec3f(0.98, 0.90, 0.68);
  }
  if (t < 0.86) {
    return vec3f(0.45, 0.78, 0.96);
  }
  return vec3f(0.92, 0.42, 0.22);
}

struct GlyphSample {
  color: vec3f,
  stroke: f32,
  aura: f32,
}

// 3x3 neighborhood so every rune wanders freely in its own random direction across cell borders
fn wanderingGlyphs(world: vec2f, cellSize: f32, time: f32) -> GlyphSample {
  let pos = world / cellSize;
  let baseCell = floor(pos);
  var out = GlyphSample(vec3f(0.0), 0.0, 0.0);

  for (var oy = -1; oy <= 1; oy = oy + 1) {
    for (var ox = -1; ox <= 1; ox = ox + 1) {
      let cell = baseCell + vec2f(f32(ox), f32(oy));
      let cellSeed = barrierHash(cell);
      let life = 4.2 + cellSeed * 3.4;
      let phase = barrierHash(cell + vec2f(19.3, 47.1)) * life;
      let cycle = floor((time + phase) / life);
      let age = fract((time + phase) / life);

      // fresh random heading, rune shape, size and hue on each lifecycle
      let id = cell + vec2f(cycle * 13.7, cycle * 29.3);
      let activeHash = barrierHash(id + vec2f(5.1, 2.7));
      if (activeHash > 0.78) {
        continue;
      }

      let heading = barrierHash(id + vec2f(11.3, 73.9)) * 6.2831853;
      let speed = 0.65 + barrierHash(id + vec2f(41.7, 3.1)) * 0.85;
      let dir = vec2f(cos(heading), sin(heading));
      let perp = vec2f(-dir.y, dir.x);
      let sway = perp * sin(age * 6.2831853 + activeHash * 6.2831853) * 0.14;
      let origin = vec2f(
        barrierHash(id + vec2f(83.2, 17.5)) - 0.5,
        barrierHash(id + vec2f(23.8, 91.4)) - 0.5,
      ) * 0.45;

      let center = cell + vec2f(0.5) + origin + dir * (age - 0.5) * speed + sway;
      let scale = 0.74 + barrierHash(id + vec2f(67.4, 59.2)) * 0.52;
      let local = (pos - center) / scale;
      if (abs(local.x) > 0.45 || abs(local.y) > 0.45) {
        continue;
      }

      let runeSeed = barrierHash(id + vec2f(101.9, 31.3));
      let d = runeSdf(local, runeSeed);
      let fade = sin(age * 3.14159265);
      let twinkle = 0.75 + 0.25 * sin(time * 4.5 + runeSeed * 12.56636);
      let weight = fade * twinkle;

      let stroke = (1.0 - smoothstep(0.026, 0.064, d)) * weight;
      let aura = (1.0 - smoothstep(0.04, 0.20, d)) * weight;
      let tint = runePalette(barrierHash(id + vec2f(157.3, 83.7)));
      let coreTint = mix(tint, vec3f(1.0, 0.96, 0.86), 0.35);

      out.color = out.color + tint * (aura * 0.60) + coreTint * (stroke * 1.40);
      out.stroke = max(out.stroke, stroke);
      out.aura = max(out.aura, aura);
    }
  }
  return out;
}

fn material(in: MaterialInput) -> vec4f {
  let time = in.params.x;
  let dissolve = in.params.y;
  let pulse = in.params.z;
  let flags = u32(in.params.w + 0.5);

  let fog = fogLightShade(in.world);
  if (fog <= 0.001) {
    return vec4f(0.0);
  }

  // burning-paper dissolve: holes open organically and expand with incandescent ember rims
  var burnEdge = 0.0;
  var burnHot = 0.0;
  if (dissolve > 0.0) {
    let n = barrierFbm(in.world * 0.011 + vec2f(4.2, 9.7));
    if (n < dissolve) {
      return vec4f(0.0);
    }
    let band = 0.16;
    burnEdge = 1.0 - smoothstep(dissolve, dissolve + band, n);
    burnHot = 1.0 - smoothstep(dissolve, dissolve + band * 0.35, n);
  }

  let glyphs = wanderingGlyphs(in.world, map.tileSize * 0.66, time);
  let shimmer = barrierNoise(in.world * 0.022 + vec2f(-time * 0.5, time * 0.35));

  // exposed edges: outer (muted soul-blue pass-through) vs inner (forged gold ward bounce)
  let dTop = in.uv.y;
  let dRight = 1.0 - in.uv.x;
  let dBottom = 1.0 - in.uv.y;
  let dLeft = in.uv.x;

  var outerDist = 1.0;
  if ((flags & 1u) != 0u) { outerDist = min(outerDist, dTop); }
  if ((flags & 2u) != 0u) { outerDist = min(outerDist, dRight); }
  if ((flags & 4u) != 0u) { outerDist = min(outerDist, dBottom); }
  if ((flags & 8u) != 0u) { outerDist = min(outerDist, dLeft); }

  var innerDist = 1.0;
  if ((flags & 16u) != 0u) { innerDist = min(innerDist, dTop); }
  if ((flags & 32u) != 0u) { innerDist = min(innerDist, dRight); }
  if ((flags & 64u) != 0u) { innerDist = min(innerDist, dBottom); }
  if ((flags & 128u) != 0u) { innerDist = min(innerDist, dLeft); }

  let outerRim = 1.0 - smoothstep(0.0, 0.2, outerDist);
  let innerRim = 1.0 - smoothstep(0.0, 0.24, innerDist);

  let baseColor = vec3f(0.18, 0.11, 0.05);
  let bronzeMist = vec3f(0.42, 0.25, 0.10);
  let outerColor = vec3f(0.40, 0.72, 0.88);
  let innerColor = vec3f(1.0, 0.66, 0.20);
  let hotColor = vec3f(1.0, 0.94, 0.76);
  let emberColor = vec3f(1.0, 0.36, 0.12);

  var color = mix(baseColor, bronzeMist, 0.25 + 0.35 * shimmer);
  color = color + glyphs.color;
  color = color + outerColor * outerRim * 0.95;
  color = color + innerColor * innerRim * 1.35;
  color = color + hotColor * (pulse * 1.15);

  // glowing charred-paper rim on dissolve holes
  let burnColor = mix(emberColor * 1.8, hotColor * 3.0, burnHot);
  color = mix(color, burnColor, burnEdge);

  let glyphGlow = glyphs.stroke * 1.35 + glyphs.aura * 0.4;
  let energy = 1.0 + glyphGlow + (outerRim * 0.9 + innerRim * 1.2) + pulse * 1.8 + burnEdge * 2.5;
  var alpha = 0.26 + glyphs.stroke * 0.62 + glyphs.aura * 0.20 + outerRim * 0.40 + innerRim * 0.54 + pulse * 0.35 + burnEdge * 0.55;
  alpha = clamp(alpha * in.color.a * fog, 0.0, 1.0);

  materialGlow = fog;
  return vec4f(color * energy * alpha, alpha);
}
