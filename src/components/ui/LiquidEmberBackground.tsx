"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSiteIntro } from "@/components/layout/SiteIntroContext";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

type LiquidEmberBackgroundProps = {
  mode?: "hero" | "ambient-page" | "unify-whisper";
  className?: string;
  onFirstFrame?: () => void;
};

const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
varying vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

function createFragmentShaderSource(
  octaves: number,
  useMediumPrecision: boolean
): string {
  return `
precision ${useMediumPrecision ? "mediump" : "highp"} float;

varying vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_hero_scroll;
uniform float u_page_scroll;
uniform float u_ambient_page;
uniform float u_unify_whisper;
uniform float u_intro_reveal;

const int FBM_OCTAVES = ${octaves};

// Pure obsidian & saturated volcanic ember palette (matches #050505 base canvas)
const vec3 COL_VOID        = vec3(0.020, 0.020, 0.020); // #050505 Deep obsidian
const vec3 COL_UNIFY_VOID  = vec3(0.0235, 0.0235, 0.0314); // #060608 Unify matte obsidian
const vec3 COL_CRIMSON     = vec3(0.357, 0.063, 0.043); // #5B100B Deep crimson shadow
const vec3 COL_DEEP_COPPER = vec3(0.580, 0.145, 0.035); // #942509 Deep burnt copper
const vec3 COL_BURNT       = vec3(0.769, 0.278, 0.043); // #C4470B Burnt orange
const vec3 COL_VOLCANIC    = vec3(0.910, 0.325, 0.039); // #E8530A Pure volcanic orange
const vec3 COL_MOLTEN      = vec3(1.000, 0.420, 0.071); // #FF6B12 Molten orange
const vec3 COL_EMBER_PEAK  = vec3(1.000, 0.569, 0.141); // #FF9124 Warm ember peak

const mat2 OCTAVE_ROT = mat2(0.80, -0.60, 0.60, 0.80);

vec3 mod289(vec3 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec2 mod289(vec2 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec3 permute(vec3 x) {
  return mod289(((x * 34.0) + 1.0) * x);
}

float snoise(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
    -0.577350269189626,
    0.024390243902439
  );
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);

  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;

  i = mod289(i);
  vec3 p = permute(
    permute(i.y + vec3(0.0, i1.y, 1.0))
    + i.x + vec3(0.0, i1.x, 1.0)
  );

  vec3 m = max(
    0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
    0.0
  );
  m = m * m;
  m = m * m;

  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;

  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);

  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.52;
  for (int i = 0; i < FBM_OCTAVES; i++) {
    value += amp * snoise(p);
    p = OCTAVE_ROT * p * 2.04 + vec2(13.7, -9.3);
    amp *= 0.50;
  }
  return value;
}

float fbmLow(vec2 p) {
  float value = 0.0;
  float amp = 0.55;
  for (int i = 0; i < 3; i++) {
    value += amp * snoise(p);
    p = OCTAVE_ROT * p * 2.02 + vec2(-7.1, 11.4);
    amp *= 0.50;
  }
  return value;
}

vec3 volcanicColor(float density, float filament, float warmth) {
  vec3 col = COL_VOID;
  col = mix(col, COL_CRIMSON,     smoothstep(0.03, 0.22, density));
  col = mix(col, COL_DEEP_COPPER, smoothstep(0.16, 0.38, density));
  col = mix(col, COL_BURNT,       smoothstep(0.30, 0.54, density + warmth * 0.12));
  col = mix(col, COL_VOLCANIC,    smoothstep(0.46, 0.72, density + warmth * 0.18 + filament * 0.10));
  col = mix(col, COL_MOLTEN,      smoothstep(0.64, 0.88, density + warmth * 0.22 + filament * 0.16));
  col = mix(col, COL_EMBER_PEAK,  smoothstep(0.82, 1.06, density + warmth * 0.24 + filament * 0.22));
  return col;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  // =========================================================================
  // UNIFY WHISPER MODE: Ultra-subtle, slow-breathing obsidian-copper crown
  // Strictly top ~22% edge behind the main Unify viewport, <= 16% luminance,
  // dissolving cleanly into pure #060608 matte obsidian before the workspace.
  // =========================================================================
  if (u_unify_whisper > 0.5) {
    float tw = u_time * 0.055;
    vec2 wp = p * vec2(1.25, 1.85);
    vec2 wq = vec2(
      fbmLow(wp + vec2(tw * 0.14, -tw * 0.08)),
      fbmLow(wp + vec2(4.7, 2.3) + vec2(-tw * 0.10, tw * 0.09))
    );
    float wFluid = fbmLow(wp + 1.35 * wq + vec2(tw * 0.08, -tw * 0.05)) * 0.5 + 0.5;
    float wWave = 0.032 * sin(uv.x * 3.6 + 0.8 + tw * 0.45) + (wFluid - 0.5) * 0.08;
    float crownMask = smoothstep(0.76 + wWave, 1.00, uv.y);
    float crownHorizontal = 0.58 + 0.42 * smoothstep(0.0, 0.82, uv.x);
    float breathe = 0.88 + 0.12 * sin(u_time * 0.28);
    float whisperDensity = clamp(crownMask * (0.50 + 0.50 * wFluid) * crownHorizontal * breathe, 0.0, 1.0);

    vec3 emberTint = mix(COL_DEEP_COPPER, COL_BURNT, smoothstep(0.16, 0.82, wFluid));
    emberTint = mix(emberTint, COL_VOLCANIC, smoothstep(0.55, 1.0, whisperDensity) * 0.52);
    vec3 wColor = mix(COL_UNIFY_VOID, emberTint, whisperDensity * 0.42);

    float wLuma = dot(wColor, vec3(0.2126, 0.7152, 0.0722));
    if (wLuma > 0.15) {
      wColor = mix(COL_UNIFY_VOID, wColor, 0.15 / wLuma);
    }
    wColor = max(wColor, COL_UNIFY_VOID);
    float wDither = (hash21(gl_FragCoord.xy + fract(u_time)) - 0.5) * (1.0 / 255.0);
    gl_FragColor = vec4(clamp(wColor + wDither, 0.0, 1.0), 1.0);
    return;
  }

  // Smooth autonomous flow + gentle whole-page vertical scroll parallax
  float tMain = u_time * 0.135;
  float tCounter = u_time * 0.108;
  float tSmoke = u_time * 0.072;
  float scrollParallax = u_page_scroll * 1.18 + u_hero_scroll * 0.32;

  // =========================================================================
  // UNIFIED DOUBLE-DOMAIN-WARPED FLUID FIELD
  // =========================================================================
  vec2 baseCoord = p * vec2(1.42, 1.66)
    + vec2(tMain * 0.17 + u_hero_scroll * 0.14, -tMain * 0.09 - scrollParallax * 0.34);

  vec2 qMain = vec2(
    fbmLow(baseCoord + vec2(tMain * 0.09, -tMain * 0.06)),
    fbmLow(baseCoord + vec2(5.2, 1.3) + vec2(-tMain * 0.07, tMain * 0.10))
  );
  vec2 rMain = vec2(
    fbmLow(baseCoord + 1.88 * qMain + vec2(1.7, 9.2) + vec2(tMain * 0.06, tMain * 0.05)),
    fbmLow(baseCoord + 1.88 * qMain + vec2(8.3, 2.8) + vec2(-tMain * 0.05, -tMain * 0.08))
  );
  vec2 warpedMain = baseCoord + 1.66 * rMain;
  float fluidMain = fbm(warpedMain) * 0.5 + 0.5;
  float veinMain = clamp(1.0 - abs(snoise(warpedMain * 1.4 + qMain * 0.85)), 0.0, 1.0);
  veinMain = veinMain * veinMain;

  vec2 counterCoord = p * vec2(1.52, 1.76)
    + vec2(-tCounter * 0.16 - u_hero_scroll * 0.12, tCounter * 0.10 - scrollParallax * 0.26);

  vec2 qCounter = vec2(
    fbmLow(counterCoord + vec2(3.1, 7.4) + vec2(-tCounter * 0.08, tCounter * 0.07)),
    fbmLow(counterCoord + vec2(6.8, 2.1) + vec2(tCounter * 0.06, -tCounter * 0.09))
  );
  vec2 rCounter = vec2(
    fbmLow(counterCoord + 1.84 * qCounter + vec2(4.2, 5.9) + vec2(-tCounter * 0.06, tCounter * 0.07)),
    fbmLow(counterCoord + 1.84 * qCounter + vec2(9.1, 1.6) + vec2(tCounter * 0.07, -tCounter * 0.05))
  );
  vec2 warpedCounter = counterCoord + 1.60 * rCounter;
  float fluidCounter = fbm(warpedCounter) * 0.5 + 0.5;
  float veinCounter = clamp(1.0 - abs(snoise(warpedCounter * 1.45 + qCounter * 0.8)), 0.0, 1.0);
  veinCounter = veinCounter * veinCounter;

  float verticalMix = smoothstep(0.22, 0.78, uv.y);
  float unifiedFluid = mix(fluidCounter, fluidMain, verticalMix);
  float unifiedVein = mix(veinCounter, veinMain, verticalMix);
  vec2 unifiedWarpR = mix(rCounter, rMain, verticalMix);

  float smokeCloud = fbmLow(
    p * 0.96 + 0.75 * mix(qCounter, qMain, verticalMix)
    + vec2(-tSmoke * 0.14, tSmoke * 0.07 - scrollParallax * 0.18)
  ) * 0.5 + 0.5;
  float smokeCarve = mix(0.38, 1.0, smoothstep(0.18, 0.80, smokeCloud));

  // Fluid-warped vertical coordinate for organic top/bottom/edge separation
  float yWarped = uv.y + (unifiedFluid - 0.5) * 0.25 + (smokeCloud - 0.5) * 0.14;

  // =========================================================================
  // THERMAL IGNITION PULSE (0.0s -> 0.85s, ZERO BLACK FLASH)
  // Starts visibly alive at Frame 0, surges briskly to a subtle ~1.10 crest
  // around u_time = 0.28s as FED Labs & Create. snap into place, then settles
  // smoothly into steady-state 1.0 by 0.85s.
  // =========================================================================
  float surgeArg = (u_time - 0.28) / 0.20;
  float surge = 0.10 * exp(-(surgeArg * surgeArg));
  float invRise = 1.0 - clamp((u_time + 0.24) / 0.78, 0.0, 1.0);
  float baseRise = 1.0 - invRise * invRise * invRise;
  float openingBloom = baseRise + surge;

  // Tiny radial warm ripple from upper canopy / center rim coupled to surge
  float rimDist = length((p - vec2(0.0, 0.16)) * vec2(0.85, 1.15));
  float rippleArg = (rimDist - (0.28 + u_time * 0.55)) / 0.24;
  float ignitionRipple = 0.08 * surge * exp(-(rippleArg * rippleArg));

  // =========================================================================
  // ZONE 1: HERO PRESENCE (top canopy + bottom plume + subtle center veins)
  // =========================================================================
  float topWave = 0.042 * sin(uv.x * 4.0 + 0.5) - 0.035 * smoothstep(0.55, 1.0, uv.x);
  float topField = smoothstep(0.64 + topWave, 0.94 + topWave, yWarped);
  float topLeftShade = mix(0.46, 1.0, smoothstep(0.0, 0.34, uv.x + (1.0 - uv.y) * 0.25));
  float topEnergy = (topField * (0.48 + 0.62 * fluidMain) * topLeftShade * 0.84 * openingBloom)
    + (topField * ignitionRipple * (0.65 + 0.35 * fluidMain));

  float dxL = (uv.x - 0.27) / 0.22;
  float dxR = (uv.x - 0.76) / 0.23;
  float botSwells = 0.068 * exp(-(dxL * dxL)) + 0.078 * exp(-(dxR * dxR));
  float botField = 1.0 - smoothstep(0.09 + botSwells, 0.39 + botSwells, yWarped);
  float botEnergy = botField * (0.48 + 0.64 * fluidCounter) * 0.78 * openingBloom;

  // Velvet obsidian center corridor: delicate dark crimson veins capped strictly <= 0.16
  // While u_intro_reveal < 1.0 (opening hold + early dissolve), briefly illuminate the central
  // band with rich swirling molten copper so the centered FED Labs stencil glows vividly,
  // then dissolve back into the velvet obsidian reading corridor before Hero text lands.
  float mArg = (uv.y - 0.5) / 0.22;
  float mArgX = (uv.x - 0.5) / 0.42;
  float introCoreBand = exp(-(mArg * mArg + mArgX * mArgX * 0.45));
  float introCoreActive = (1.0 - smoothstep(0.08, 0.62, u_intro_reveal))
    * (1.0 - smoothstep(0.0, 0.08, u_hero_scroll))
    * u_ambient_page;
  float introCoreFill = introCoreBand
    * (0.50 + 0.50 * unifiedFluid + 0.28 * unifiedVein)
    * 0.94
    * introCoreActive;

  float midCurrentNoise = fbmLow(
    p * vec2(1.25, 1.35) + unifiedWarpR * 1.15 + vec2(tSmoke * 0.11, -tSmoke * 0.08)
  ) * 0.5 + 0.5;
  float centerCorridor = smoothstep(0.12, 0.44, length((p - vec2(0.0, 0.03)) * vec2(0.78, 1.38)));
  float midCurrent = smoothstep(0.32, 0.86, midCurrentNoise)
    * (0.10 + 0.10 * unifiedFluid + 0.06 * unifiedVein)
    * mix(0.32, 1.0, centerCorridor)
    * openingBloom;
  midCurrent = min(midCurrent, 0.16);

  float heroDensity = clamp(max(max(max(topEnergy, botEnergy), midCurrent), introCoreFill) * smokeCarve, 0.0, 1.0);

  // =========================================================================
  // ZONE 2: MEDITATIVE EDITORIAL BODY WHISPER (~9-13% LUMINANCE ALONG EDGES)
  // Soft crimson/copper tendrils hug outer left/right margins while center
  // reading column stays deep obsidian (>12:1 contrast for body copy).
  // =========================================================================
  float edgeDist = abs(uv.x - 0.5) * 2.0;
  float outerEdgeBand = smoothstep(0.34, 0.98, edgeDist + (unifiedFluid - 0.5) * 0.24);
  float whisperFlow = smoothstep(0.24, 0.84, unifiedFluid * 0.72 + unifiedVein * 0.28);
  float bodyWhisperDensity = outerEdgeBand * whisperFlow * smokeCarve * 0.24;

  // =========================================================================
  // PERSISTENT TOP-CANOPY RIBBON (glides behind transparent fixed header)
  // Organically fluid-warped upper contour (~16-20% down viewport) so there
  // is NEVER a flat horizontal bar, tapering cleanly to #050505 obsidian
  // below the navbar so scrolled body copy retains >12:1 contrast.
  // =========================================================================
  float navWave = topWave * 0.85
    + (fluidMain - 0.5) * 0.065
    + (smokeCloud - 0.5) * 0.045;
  float topNavField = smoothstep(0.81 + navWave, 0.985 + navWave * 0.35, yWarped);
  float topNavBound = smoothstep(0.76, 0.965, uv.y + (fluidMain - 0.5) * 0.055);
  float topNavRibbonMask = topNavField * topNavBound;
  float topNavLeftShade = mix(0.62, 1.0, smoothstep(0.0, 0.36, uv.x + (1.0 - uv.y) * 0.20));
  float topNavRibbonDensity = topNavRibbonMask
    * (0.48 + 0.52 * fluidMain)
    * topNavLeftShade
    * mix(0.56, 1.0, smoothstep(0.18, 0.82, smokeCloud))
    * 0.56
    * u_ambient_page;

  // =========================================================================
  // ZONE 3: CLOSING HORIZON PLUME (~26-30% WARM BOOKEND ABOVE FOOTER)
  // =========================================================================
  float closingSwell = smoothstep(0.76, 0.94, u_page_scroll) * u_ambient_page;
  float horizonField = 1.0 - smoothstep(0.04, 0.50, yWarped - 0.04 * sin(uv.x * 3.14159));
  float closingPlumeDensity = horizonField * (0.36 + 0.44 * fluidCounter) * smokeCarve * 0.54 * closingSwell;

  // Smoothly blend Hero -> Persistent Top Ribbon + Editorial Body Whisper -> Closing Plume
  float heroPresence = mix(1.0, 1.0 - smoothstep(0.05, 1.0, u_hero_scroll), u_ambient_page);
  float bodyAndClose = max(max(bodyWhisperDensity, topNavRibbonDensity), closingPlumeDensity);
  float eqDensity = mix(bodyAndClose, heroDensity, heroPresence);

  // Extra soft hazy diffusion along cloud fringes
  float hazeEdge = pow(max(eqDensity, 0.0001), 1.24) * 0.88 + eqDensity * smokeCloud * 0.16;
  eqDensity = clamp(mix(eqDensity, hazeEdge, 0.34), 0.0, 1.0);

  // Warmth tuned per zone so top ribbon glows burnt-copper/volcanic amber and body whispers stay subtle crimson
  float heroWarmth = (topField * (0.34 + 0.40 * smoothstep(0.22, 0.96, uv.x)))
    + (botField * 0.42)
    + (length(unifiedWarpR) - 0.5) * 0.22
    + ignitionRipple * 1.4
    + introCoreFill * 0.44
    - (1.0 - max(max(topField, botField), introCoreFill)) * 0.24;
  float ribbonWarmth = topNavRibbonMask * (0.28 + 0.26 * smoothstep(0.18, 0.92, uv.x)) * u_ambient_page;
  float ambientWarmth = mix(-0.18, 0.26, closingSwell * horizonField) + ribbonWarmth;
  float warmth = clamp(mix(ambientWarmth, heroWarmth, heroPresence), -0.35, 0.46);

  vec3 baseColor = volcanicColor(eqDensity, unifiedVein, warmth);

  // =========================================================================
  // RESTRAINED METALLIC COPPER OIL SHEEN (SCALED WITH ZONE PRESENCE)
  // =========================================================================
  float eps = 0.024;
  vec2 activeCoord = mix(warpedCounter, warpedMain, verticalMix);
  float hL = snoise(activeCoord - vec2(eps, 0.0));
  float hR = snoise(activeCoord + vec2(eps, 0.0));
  float hD = snoise(activeCoord - vec2(0.0, eps));
  float hU = snoise(activeCoord + vec2(0.0, eps));
  vec3 normal = normalize(vec3((hL - hR) * 2.6, (hD - hU) * 2.6, 1.0));

  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 lightKey = normalize(vec3(0.48, 0.60, 0.58));
  vec3 lightFill = normalize(vec3(-0.46, -0.52, 0.70));
  vec3 halfKey = normalize(lightKey + viewDir);
  vec3 halfFill = normalize(lightFill + viewDir);

  float specKey = pow(max(dot(normal, halfKey), 0.0001), 18.0);
  float specFill = pow(max(dot(normal, halfFill), 0.0001), 15.0);
  float fresnel = pow(max(1.0 - max(dot(normal, viewDir), 0.0), 0.0001), 2.6);

  float oilMask = smoothstep(0.22, 0.78, eqDensity)
    * mix(0.35, 1.0, max(max(heroPresence, closingSwell * 0.6), topNavRibbonMask * 0.65 * u_ambient_page));
  vec3 copperSheen =
    mix(COL_VOLCANIC, COL_EMBER_PEAK, 0.45) * specKey * 0.072
    + COL_BURNT * specFill * 0.032
    + mix(COL_CRIMSON, COL_MOLTEN, 0.5) * fresnel * 0.042;
  baseColor += copperSheen * oilMask;

  // Fine suspended ember specks strictly inside active glowing hero/closing ridges
  vec2 speckUv = p * 36.0 + unifiedWarpR * 4.0 + vec2(tMain * 0.42, -tCounter * 0.32 - scrollParallax * 1.4);
  vec2 cellId = floor(speckUv);
  vec2 cellLocal = fract(speckUv) - 0.5;
  float cellRand = hash21(cellId);
  vec2 jitter = vec2(hash21(cellId + 17.3), hash21(cellId + 31.7)) - 0.5;
  float speckDist = length(cellLocal - jitter * 0.55);
  float speckDot = (1.0 - smoothstep(0.03, 0.135, speckDist)) * step(0.955, cellRand);
  float twinkle = 0.50 + 0.50 * sin(u_time * (1.5 + cellRand * 1.9) + cellRand * 39.0);
  float speckMask = smoothstep(0.42, 0.86, eqDensity) * max(heroPresence, closingSwell * 0.55);
  baseColor += mix(COL_MOLTEN, COL_EMBER_PEAK, cellRand) * speckDot * twinkle * speckMask * 0.30;

  // Filmic exposure curve: preserves saturated copper/crimson while deepening velvet blacks
  baseColor = pow(max(baseColor, vec3(0.0001)), vec3(1.16)) * 0.66;

  // Keep true #050505 obsidian floor (never crushes below COL_VOID)
  baseColor = max(baseColor, COL_VOID);

  // Gentle upper-edge mood gradient (0.90..1.0) so liquid smoke glows richly behind header text
  float topHeaderMood = mix(0.90, 1.0, 1.0 - smoothstep(0.86, 1.0, uv.y));
  baseColor = mix(COL_VOID, baseColor, topHeaderMood);

  // Subtle side framing
  float sideVig = 1.0 - 0.10 * smoothstep(0.65, 1.18, edgeDist) * heroPresence;
  baseColor = mix(COL_VOID, baseColor, sideVig);

  // =========================================================================
  // ALCHEMICAL FBM LIQUID-SMOKE DISSOLVE (u_intro_reveal: 0.0 -> 1.0)
  // Organically eats away the #050505 darkness from center outward like
  // swirling volcanic smoke breaking free, ringed by a warm copper rim.
  // =========================================================================
  if (u_intro_reveal < 0.999 && u_ambient_page > 0.5) {
    float smokeNoise = unifiedFluid * 0.58 + smokeCloud * 0.42;
    float radial = length(p * vec2(0.72, 1.05));
    float threshold = mix(-0.18, 1.48, u_intro_reveal);
    float smokeMask = smoothstep(
      threshold - 0.34,
      threshold + 0.08,
      radial - (smokeNoise - 0.5) * 0.52
    );
    float revealed = 1.0 - smokeMask;

    // Keep live molten ember glowing cleanly behind the centered FED Labs stencil during hold
    float cX = (uv.x - 0.5) / 0.38;
    float cY = (uv.y - 0.5) / 0.16;
    float letterCore = exp(-(cX * cX + cY * cY))
      * (1.0 - smoothstep(0.05, 0.45, u_intro_reveal));
    float effectiveReveal = clamp(max(revealed, letterCore), 0.0, 1.0);

    // Restrained warm ember edge glow along the receding liquid-smoke frontier
    float frontier = smoothstep(0.0, 0.35, revealed)
      * (1.0 - smoothstep(0.55, 1.0, revealed));
    float frontierActive = smoothstep(0.01, 0.12, u_intro_reveal)
      * (1.0 - smoothstep(0.86, 1.0, u_intro_reveal));
    vec3 frontierGlow = COL_MOLTEN * frontier * (0.45 + 0.55 * unifiedVein) * 0.32 * frontierActive;

    baseColor = mix(COL_VOID, baseColor, effectiveReveal) + frontierGlow;
    baseColor = max(baseColor, COL_VOID);
  }

  // Anti-banding dither
  float dither = (hash21(gl_FragCoord.xy + fract(u_time)) - 0.5) * (1.0 / 255.0);
  baseColor += dither;

  gl_FragColor = vec4(clamp(baseColor, 0.0, 1.0), 1.0);
}
`;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vertexSource: string,
  fragmentSource: string
): {
  program: WebGLProgram;
  vertexShader: WebGLShader;
  fragmentShader: WebGLShader;
} | null {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertexShader || !fragmentShader) {
    if (vertexShader) gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    return null;
  }

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    return null;
  }

  return { program, vertexShader, fragmentShader };
}

export function LiquidEmberBackground({
  mode = "ambient-page",
  className = "",
  onFirstFrame,
}: LiquidEmberBackgroundProps) {
  const { revealRef, notifyFirstFrame } = useSiteIntro();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onFirstFrameRef = useRef(onFirstFrame);
  const notifyIntroFirstFrameRef = useRef(notifyFirstFrame);
  const [useCssFallback, setUseCssFallback] = useState(false);

  useEffect(() => {
    onFirstFrameRef.current = onFirstFrame;
  }, [onFirstFrame]);

  useEffect(() => {
    notifyIntroFirstFrameRef.current = notifyFirstFrame;
  }, [notifyFirstFrame]);

  useIsomorphicLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };

    const signalFirstFrame = () => {
      onFirstFrameRef.current?.();
      if (mode === "ambient-page") {
        notifyIntroFirstFrameRef.current();
      }
    };

    if (motionQuery.matches || nav.connection?.saveData) {
      setUseCssFallback(true);
      signalFirstFrame();
      return;
    }

    const isUnifyWhisper = mode === "unify-whisper";

    const isLowTier =
      window.innerWidth < 768 ||
      (navigator.hardwareConcurrency ?? 8) <= 4 ||
      (nav.deviceMemory ?? 8) <= 4;

    const dprCap = isUnifyWhisper ? 0.65 : isLowTier ? 1.15 : 1.5;
    const maxInternalWidth = isUnifyWhisper ? 960 : isLowTier ? 1280 : 2048;
    const octaves = isUnifyWhisper ? 3 : isLowTier ? 4 : 5;

    const contextOptions: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    };

    const gl = (canvas.getContext("webgl2", contextOptions) ??
      canvas.getContext("webgl", contextOptions)) as WebGLRenderingContext | null;
    if (!gl || typeof gl.createShader !== "function") {
      setUseCssFallback(true);
      signalFirstFrame();
      return;
    }

    const highFloatPrecision =
      typeof gl.getShaderPrecisionFormat === "function"
        ? gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
        : null;
    const useMediumPrecision = (highFloatPrecision?.precision ?? 0) === 0;
    const fragmentSource = createFragmentShaderSource(
      octaves,
      useMediumPrecision
    );

    let program: WebGLProgram | null = null;
    let vertexShader: WebGLShader | null = null;
    let fragmentShader: WebGLShader | null = null;
    let quadBuffer: WebGLBuffer | null = null;

    let uResolution: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uHeroScroll: WebGLUniformLocation | null = null;
    let uPageScroll: WebGLUniformLocation | null = null;
    let uAmbientPage: WebGLUniformLocation | null = null;
    let uUnifyWhisper: WebGLUniformLocation | null = null;
    let uIntroReveal: WebGLUniformLocation | null = null;

    let disposed = false;
    let contextLost = false;
    let isPageHidden = document.hidden;
    let rafId: number | null = null;

    const initNow = performance.now();
    let lastRafTime = initNow;
    let lastDrawTime = initNow;
    let elapsedSeconds = 0;

    // Runtime performance watchdog state
    let slowFrameCount = 0;
    let watchdogTriggered = false;
    let watchdogScaleMultiplier = 1.0;
    let watchdogCapped24Fps = false;

    const isAmbientPage = mode === "ambient-page";

    let cachedViewportHeight = Math.max(window.innerHeight, 1);
    let cachedMaxScroll = Math.max(
      document.documentElement.scrollHeight - window.innerHeight,
      1
    );
    let heroScrollTarget = 0;
    let heroScrollCurrent = 0;
    let pageScrollTarget = 0;
    let pageScrollCurrent = 0;

    const cleanupGlResources = () => {
      if (quadBuffer) {
        gl.deleteBuffer(quadBuffer);
        quadBuffer = null;
      }
      if (program) {
        gl.deleteProgram(program);
        program = null;
      }
      if (vertexShader) {
        gl.deleteShader(vertexShader);
        vertexShader = null;
      }
      if (fragmentShader) {
        gl.deleteShader(fragmentShader);
        fragmentShader = null;
      }
    };

    const initPipeline = (): boolean => {
      cleanupGlResources();
      const created = createProgram(gl, VERTEX_SHADER_SOURCE, fragmentSource);
      if (!created) return false;

      program = created.program;
      vertexShader = created.vertexShader;
      fragmentShader = created.fragmentShader;

      quadBuffer = gl.createBuffer();
      if (!quadBuffer) {
        cleanupGlResources();
        return false;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, "a_position");
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      uResolution = gl.getUniformLocation(program, "u_resolution");
      uTime = gl.getUniformLocation(program, "u_time");
      uHeroScroll = gl.getUniformLocation(program, "u_hero_scroll");
      uPageScroll = gl.getUniformLocation(program, "u_page_scroll");
      uAmbientPage = gl.getUniformLocation(program, "u_ambient_page");
      uUnifyWhisper = gl.getUniformLocation(program, "u_unify_whisper");
      uIntroReveal = gl.getUniformLocation(program, "u_intro_reveal");

      return true;
    };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width > 0 ? rect.width : window.innerWidth;
      const height = rect.height > 0 ? rect.height : window.innerHeight;
      if (width <= 0 || height <= 0) return;

      cachedViewportHeight = Math.max(window.innerHeight, 1);
      cachedMaxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );

      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      const rawWidth = width * dpr * watchdogScaleMultiplier;
      const clampedWidth = Math.min(rawWidth, maxInternalWidth);
      const aspectRatio = height / width;

      const nextWidth = Math.max(1, Math.round(clampedWidth));
      const nextHeight = Math.max(1, Math.round(clampedWidth * aspectRatio));

      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }
      if (!contextLost) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    };

    const updateScrollTargets = (snap = false) => {
      const y = window.scrollY;
      cachedMaxScroll = Math.max(
        document.documentElement.scrollHeight - cachedViewportHeight,
        1
      );
      heroScrollTarget = Math.max(0, Math.min(1, y / cachedViewportHeight));
      pageScrollTarget = Math.max(0, Math.min(1, y / cachedMaxScroll));
      if (snap) {
        heroScrollCurrent = heroScrollTarget;
        pageScrollCurrent = pageScrollTarget;
      }
    };

    const drawFrame = () => {
      if (!program || contextLost) return;
      const introReveal = isAmbientPage ? revealRef.current : 1.0;
      gl.useProgram(program);
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsedSeconds);
      gl.uniform1f(uHeroScroll, heroScrollCurrent);
      gl.uniform1f(uPageScroll, pageScrollCurrent);
      gl.uniform1f(uAmbientPage, isAmbientPage ? 1.0 : 0.0);
      gl.uniform1f(uUnifyWhisper, isUnifyWhisper ? 1.0 : 0.0);
      gl.uniform1f(uIntroReveal, introReveal);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const render = (now: number) => {
      rafId = null;
      if (disposed || contextLost || isPageHidden || !program) {
        return;
      }

      const frameGap = now - lastRafTime;
      lastRafTime = now;
      if (
        !watchdogTriggered &&
        elapsedSeconds > 1.0 &&
        elapsedSeconds < 14
      ) {
        if (frameGap > 95) {
          slowFrameCount += 1;
          if (slowFrameCount >= 12) {
            watchdogTriggered = true;
            watchdogScaleMultiplier = 0.85;
            watchdogCapped24Fps = true;
            syncSize();
          }
        } else {
          slowFrameCount = 0;
        }
      }

      // 60fps during the 1.1s opening FBM smoke dissolve, then calm 30fps hero / 24fps body
      const isIntroDissolving = isAmbientPage && revealRef.current < 0.999;
      const inAmbientBody = isAmbientPage && heroScrollCurrent >= 0.96;
      const minFrameMs = isUnifyWhisper
        ? 55
        : isIntroDissolving
          ? 15
          : watchdogCapped24Fps || isLowTier || inAmbientBody
            ? 41
            : 33;

      if (now - lastDrawTime < minFrameMs) {
        rafId = window.requestAnimationFrame(render);
        return;
      }

      const dt = Math.min((now - lastDrawTime) / 1000, 0.1);
      lastDrawTime = now;
      elapsedSeconds += dt;

      const damp = 1 - Math.exp(-7.5 * dt);
      heroScrollCurrent += (heroScrollTarget - heroScrollCurrent) * damp;
      pageScrollCurrent += (pageScrollTarget - pageScrollCurrent) * damp;

      drawFrame();

      rafId = window.requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (disposed || contextLost || isPageHidden || rafId !== null) {
        return;
      }
      const resumeNow = performance.now();
      lastRafTime = resumeNow;
      lastDrawTime = resumeNow;
      slowFrameCount = 0;
      rafId = window.requestAnimationFrame(render);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    if (!initPipeline()) {
      setUseCssFallback(true);
      signalFirstFrame();
      return;
    }

    // Synchronous Frame 0 paint before first browser composite — zero flash
    syncSize();
    updateScrollTargets(true);
    drawFrame();
    signalFirstFrame();

    const handleScroll = () => {
      updateScrollTargets(false);
    };

    const handleVisibilityChange = () => {
      isPageHidden = document.hidden;
      if (isPageHidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      stopLoop();
    };

    const handleContextRestored = () => {
      contextLost = false;
      if (initPipeline()) {
        syncSize();
        updateScrollTargets(true);
        drawFrame();
        startLoop();
      }
    };

    const handleReducedMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        stopLoop();
        setUseCssFallback(true);
      } else {
        setUseCssFallback(false);
        startLoop();
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      syncSize();
    });
    resizeObserver.observe(canvas);
    resizeObserver.observe(document.documentElement);

    if (!isUnifyWhisper) {
      window.addEventListener("scroll", handleScroll, { passive: true });
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    canvas.addEventListener("webglcontextlost", handleContextLost);
    canvas.addEventListener("webglcontextrestored", handleContextRestored);
    motionQuery.addEventListener("change", handleReducedMotionChange);

    startLoop();

    return () => {
      disposed = true;
      stopLoop();
      resizeObserver.disconnect();
      if (!isUnifyWhisper) {
        window.removeEventListener("scroll", handleScroll);
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);
      motionQuery.removeEventListener("change", handleReducedMotionChange);
      cleanupGlResources();
    };
  }, [mode, revealRef]);

  const positionClass =
    mode === "ambient-page"
      ? "fixed inset-0 z-0"
      : "absolute inset-0 z-0";

  if (useCssFallback) {
    if (mode === "unify-whisper") {
      return (
        <div
          aria-hidden="true"
          className={`pointer-events-none h-full w-full ${positionClass} ${className}`.trim()}
          style={{
            backgroundColor: "#060608",
            backgroundImage: [
              "radial-gradient(ellipse 84% 26% at 56% -6%, rgba(232, 83, 10, 0.17) 0%, rgba(148, 37, 9, 0.08) 46%, transparent 80%)",
              "radial-gradient(ellipse 48% 20% at 22% -4%, rgba(148, 37, 9, 0.11) 0%, transparent 72%)",
            ].join(", "),
          }}
        />
      );
    }

    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none h-full w-full ${positionClass} ${className}`.trim()}
        style={{
          backgroundColor: "#050505",
          backgroundImage: [
            "radial-gradient(ellipse 92% 20% at 52% -2%, rgba(232, 83, 10, 0.26) 0%, rgba(148, 37, 9, 0.14) 48%, transparent 82%)",
            "radial-gradient(ellipse 68% 34% at 68% 0%, rgba(232, 83, 10, 0.20) 0%, rgba(91, 16, 11, 0.08) 46%, transparent 74%)",
            "radial-gradient(ellipse 56% 32% at 24% 100%, rgba(196, 71, 11, 0.16) 0%, transparent 70%)",
            "radial-gradient(ellipse 46% 30% at 82% 100%, rgba(148, 37, 9, 0.14) 0%, transparent 68%)",
          ].join(", "),
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${
        mode === "unify-whisper" ? "bg-[#060608]" : "bg-[#050505]"
      } ${positionClass} ${className}`.trim()}
    />
  );
}
