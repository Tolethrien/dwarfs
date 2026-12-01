// 3D dome liquid-glass warp + traveling magic currents on impact; after globals.wgsl
// in.params: x centerTileX, y centerTileY, z radiusTiles, w (>= 0 dissolve 0..1.16, < 0 -pulse)
// layer.center: impact point in dome-normalized coords, layer.reach: wave progress 0..1,
// layer.smoothness: 0 bounce (forged gold) / 1 entry (soul-blue)

fn sampleScene(uv: vec2f) -> vec3f {
  let s = textureSampleLevel(source, texSampler, clamp(uv, vec2f(0.001), vec2f(0.999)), 0.0);
  return s.rgb / max(s.a, 0.0001);
}

// matches BlocksID: void (0), obsidian (7), reinforcedObsidian (8), crackedObsidian (9)
fn isObsidianTile(tile: vec2i, size: vec2i) -> bool {
  if (tile.x < 0 || tile.y < 0 || tile.x >= size.x || tile.y >= size.y) {
    return true;
  }
  let kind = tileType(tiles[tileAt(tile, size)]);
  return kind == 0u || kind == 7u || kind == 8u || kind == 9u;
}

fn blockedByObsidian(centerTile: vec2f, targetTile: vec2f, size: vec2i) -> bool {
  if (isObsidianTile(vec2i(targetTile), size)) {
    return true;
  }
  let delta = targetTile - centerTile;
  let steps = min(i32(ceil(max(abs(delta.x), abs(delta.y)))), 16);
  if (steps <= 0) {
    return false;
  }
  for (var step = 1; step <= steps; step = step + 1) {
    let sample = round(centerTile + delta * (f32(step) / f32(steps)));
    if (isObsidianTile(vec2i(sample), size)) {
      return true;
    }
  }
  return false;
}

fn effect(in: EffectInput) -> vec4f {
  let centerTile = vec2f(in.params.x, in.params.y);
  let radiusTiles = in.params.z;
  if (radiusTiles <= 0.0) {
    return vec4f(in.scene, 0.0);
  }

  // exact Minecraft voxel-disk interior mask, clipped cleanly by obsidian
  let tileSize = map.tileSize;
  let tile = floor(in.world / tileSize);
  let dTile = tile - centerTile;
  if (dot(dTile, dTile) > radiusTiles * radiusTiles) {
    return vec4f(in.scene, 0.0);
  }
  if (blockedByObsidian(centerTile, tile, vec2i(map.sizeInTiles))) {
    return vec4f(in.scene, 0.0);
  }

  let fog = fogLightShade(in.world);
  if (fog <= 0.001) {
    return vec4f(in.scene, 0.0);
  }

  let dissolve = max(in.params.w, 0.0);
  let pulse = max(-in.params.w, 0.0);

  // melt away through organic burning-paper holes together with the barrier wall
  var meltFade = fog;
  if (dissolve > 0.0) {
    let n = fbm(in.world * 0.011 + vec2f(4.2, 9.7));
    if (n < dissolve) {
      return vec4f(in.scene, 0.0);
    }
    meltFade = fog * smoothstep(dissolve, dissolve + 0.14, n);
  }

  let centerWorld = (centerTile + 0.5) * tileSize;
  let radiusPx = (radiusTiles + 0.5) * tileSize;
  let rel = (in.world - centerWorld) / radiusPx;
  let r = length(rel);
  let rClamped = min(r, 0.995);
  let dir = rel / max(r, 0.0001);

  // 3D hemisphere surface normal for subtle dome curvature + glass sheen
  let domeZ = sqrt(max(1.0 - rClamped * rClamped, 0.0));
  let normal = vec3f(rel.x, rel.y, domeZ);

  // subtle 3D dome curvature, dominated by a living, gently swimming arcane ripple
  let bulge = 0.014 * rClamped * (1.0 - rClamped * rClamped * 0.65);
  let edgeBend = pow(rClamped, 2.2) * 0.032;
  var warpWorld = -dir * (bulge + edgeBend) * radiusPx;

  let t = in.time;
  let flowCoord = in.world * 0.0042;
  let drift = vec2f(
    valueNoise(flowCoord + vec2f(t * 0.65, -t * 0.48)) - 0.5,
    valueNoise(flowCoord + vec2f(-t * 0.52 + 11.4, t * 0.61 + 5.7)) - 0.5,
  );
  let wave = vec2f(
    sin(in.world.y * 0.016 + t * 2.1 + in.world.x * 0.006),
    cos(in.world.x * 0.015 - t * 1.85 + in.world.y * 0.005),
  ) * 0.35;
  let rippleStrength = (24.0 + pulse * 18.0) * (0.55 + 0.45 * rClamped);
  warpWorld = warpWorld + (drift + wave) * rippleStrength;

  // localized magic currents rippling a few blocks out from the impact/entry spot
  var currentGlow = 0.0;
  var currentArc = 0.0;
  var currentShock = 0.0;
  let waveProgress = layer.reach;
  if (waveProgress > 0.001 && waveProgress < 1.0) {
    let fromHit = rel - layer.center;
    let dHit = length(fromHit);
    let localFade = 1.0 - smoothstep(0.10, 0.58, dHit);
    if (localFade > 0.0) {
      let hitDir = fromHit / max(dHit, 0.0001);
      let front = waveProgress * 0.52;
      let jag = (fbm(in.world * 0.018 + vec2f(t * 1.8, -t * 1.4)) - 0.5) * 0.12;
      let band = abs(dHit - front + jag);
      let fadeOut = (1.0 - waveProgress) * localFade;

      let crest = (1.0 - smoothstep(0.0, 0.15, band)) * fadeOut;
      let ridgeA = 1.0 - abs(valueNoise(in.world * 0.032 + vec2f(t * 3.1, -t * 2.2)) * 2.0 - 1.0);
      let ridgeB = 1.0 - abs(valueNoise(in.world * 0.052 + vec2f(-t * 2.6 + 7.3, t * 2.9)) * 2.0 - 1.0);
      let veins = pow(max(ridgeA, ridgeB), 5.0);
      let fineRing = (1.0 - smoothstep(0.0, 0.05, band)) * fadeOut;

      currentGlow = crest * 0.35 + fineRing * 0.25;
      currentArc = fineRing * 0.35 + crest * veins * 1.1;
      currentShock = crest;
      warpWorld = warpWorld + hitDir * (currentShock * 12.0);
    }
  }

  // world-space offset -> screen UV offset (respects camera zoom & rotation)
  var offsetPx = warpWorld * camera.scale;
  if (camera.rotation != 0.0) {
    let c = cos(camera.rotation);
    let s = sin(camera.rotation);
    offsetPx = vec2f(offsetPx.x * c - offsetPx.y * s, offsetPx.x * s + offsetPx.y * c);
  }
  let offsetUv = offsetPx / frame.renderSize;

  // subtle chromatic prism shimmer in the flowing field
  let disp = 0.05 + 0.1 * pow(rClamped, 2.0) + pulse * 0.08 + currentShock * 0.14;
  let red = sampleScene(in.uv + offsetUv * (1.0 + disp)).r;
  let green = sampleScene(in.uv + offsetUv).g;
  let blue = sampleScene(in.uv + offsetUv * (1.0 - disp)).b;
  var refracted = vec3f(red, green, blue);

  // 3D glass dome Fresnel rim sheen + subtle warm dwarven rune highlight
  let fresnel = pow(1.0 - domeZ, 2.6);
  let lightDir = normalize(vec3f(-0.42, -0.55, 0.72));
  let spec = pow(max(dot(normal, lightDir), 0.0), 14.0);
  let glassTint = vec3f(0.85, 0.62, 0.28);
  let highlightColor = vec3f(1.0, 0.90, 0.70);

  refracted = refracted + glassTint * (fresnel * (0.10 + pulse * 0.12));
  refracted = refracted + highlightColor * (spec * 0.09);

  // add the traveling arcane currents (forged gold on bounce, soul-blue on entry)
  if (currentGlow > 0.0 || currentArc > 0.0) {
    let isEntry = layer.smoothness;
    let waveColor = mix(vec3f(1.0, 0.68, 0.22), vec3f(0.42, 0.80, 0.98), isEntry);
    let coreColor = mix(vec3f(1.0, 0.95, 0.78), vec3f(0.88, 0.97, 1.0), isEntry);
    refracted = refracted + waveColor * (currentGlow * 0.24) + coreColor * (currentArc * 0.38);
  }

  return vec4f(refracted, meltFade);
}
