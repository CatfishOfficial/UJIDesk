import { useEffect, useRef } from 'react';

/**
 * Customize → Background → Stars: the Milky Way, in big pixels like Pixel
 * waves. One small WebGL shader, drawn at a third of the
 * screen's size and scaled up crisp, so it costs about a ninth of a full-size
 * one. The sky turns slowly (as it does over a night), stars twinkle and
 * brighten near the cursor, and now and then one shoots across.
 *
 * By day it's the same sky as a star chart: ink stars on the board's colour.
 * Or, given a horizon colour, it's twilight: the sky deepens upward from a
 * warm glow, and the stars come out above it.
 */

export interface MilkyWayColors {
  /** The sky at its darkest (the board). */
  sky: string;
  /** The glow of the band. */
  band: string;
  /** The warm core, low on the left. */
  core: string;
  star: string;
  /** A deeper colour washed across the empty sky in big soft patches. */
  tint: string;
  /** Cool clouds that drift through the band. */
  cool: string;
  /** Glowing nebula patches in the band. */
  nebula: string;
  /** Twilight: the glow along the bottom. Leave out for an even sky. */
  horizon?: string;
}

interface Props {
  colors: MilkyWayColors;
  /** One frame and no more (Lite quality, reduced motion). */
  still?: boolean;
  /** Screen pixels per sky pixel. */
  pixel?: number;
}

const VERT = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

// Units are sky pixels (screen pixels / pixel). y goes up from the bottom.
const FRAG = `precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uSky, uBand, uCore, uStar, uTint, uCool, uNebula;
uniform vec3 uHorizon;
uniform float uDark, uDusk;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return v;
}
// Ordered dithering, the same 4×4 Bayer pattern as Pixel waves.
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

mat2 rot(float t) { float c = cos(t), s = sin(t); return mat2(c, -s, s, c); }

// One layer of stars, each a point in the turning sky. Returns its colour and brightness.
// cell: sky pixels per cell; chance: how many cells have one; cross: bright ones get arms.
vec4 starLayer(vec2 sp, vec2 pix, mat2 back, vec2 pole, float cell, float chance, float band, bool cross) {
  float lit = 0.0;
  vec3 hue = uStar;
  vec2 c0 = floor(sp / cell);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = c0 + vec2(float(i), float(j));
    float h = hash(c * 1.7 + cell);
    if (h > chance * (1.0 + band * 2.5)) continue;
    vec2 star = (c + vec2(hash(c + 3.1), hash(c + 5.7))) * cell;
    // Where that star lands on screen, to the pixel: each star lights exactly one.
    vec2 at = floor(back * (star - pole) + pole);
    vec2 d = abs(pix - at);
    float b = pow(hash(c + 9.3), 3.0);
    float tw = 0.6 + 0.4 * sin(uTime * (0.8 + 2.5 * hash(c + 2.2)) + hash(c + 4.4) * 6.283);
    float near = 1.0 - smoothstep(10.0, 40.0, length(at - uMouse));
    float s = (0.35 + 0.65 * b) * mix(1.0, tw, 0.4 + 0.6 * b) + near * (0.6 + 0.6 * tw);
    float k = d.x + d.y < 0.5 ? s : cross && d.x + d.y < 1.5 && b > 0.35 ? s * 0.42 : 0.0;
    if (k > lit) {
      lit = k;
      // Stars come in colours, as real ones do: blue-white, white, gold, orange.
      float tone = hash(c + 7.7);
      vec3 warm = mix(vec3(1.0, 0.82, 0.55), vec3(1.0, 0.62, 0.42), step(0.93, tone));
      vec3 tint = tone < 0.32 ? vec3(0.62, 0.76, 1.0) : tone > 0.8 ? warm : vec3(1.0);
      // By day the stars are ink, so their colours go deep instead of bright.
      hue = mix(uStar * tint, mix(uStar, tint * 0.45, 0.5), 1.0 - uDark);
    }
  }
  return vec4(hue, lit);
}

void main() {
  vec2 pix = floor(gl_FragCoord.xy);
  // The sky turns about a pole off the top-left corner: a slow sway, a few
  // minutes each way, so the band drifts but always sits where it looks best.
  vec2 pole = vec2(-0.35 * uRes.x, 1.5 * uRes.y);
  float turn = 0.06 * sin(uTime * 0.02);
  vec2 sp = rot(turn) * (pix + 0.5 - pole) + pole;
  mat2 back = rot(-turn);

  vec2 uv = sp / uRes.y;
  float aspect = uRes.x / uRes.y;
  // The band: a wavy stripe from the lower left up across the sky.
  vec2 dir = normalize(vec2(1.0, 0.84));
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 rel = uv - vec2(0.6 * aspect, 0.55);
  float along = dot(rel, dir);
  float across = dot(rel, nrm) + (fbm(uv * 1.6 + 3.0) - 0.5) * 0.16;
  float band = exp(-across * across / (2.0 * 0.12 * 0.12));
  float cloud = fbm(uv * 3.2 + vec2(0.0, 7.0));
  float glow = band * (0.35 + 0.95 * cloud * cloud);
  // The dark rift: a long, wiggling lane of dust down the band, broken up in places.
  float laneAt = across - 0.012 - (fbm(vec2(along * 3.5, 5.0)) - 0.5) * 0.08;
  float laneW = 0.016 + 0.018 * fbm(vec2(along * 5.0, 9.0));
  float lane = exp(-laneAt * laneAt / (2.0 * laneW * laneW));
  lane *= smoothstep(0.32, 0.6, fbm(vec2(along * 4.0, across * 14.0) + 2.0));
  // Wisps of dust off to the sides, stretched the same way.
  float wisp = smoothstep(0.58, 0.8, fbm(vec2(along * 6.0, across * 22.0) + 13.0)) * band;
  glow *= (1.0 - 0.85 * lane) * (1.0 - 0.5 * wisp);
  // The bright, warm core, low on the left where the band comes up from the bottom.
  float core = exp(-((along + 0.5) * (along + 0.5) / 0.05 + across * across / 0.018)) * (0.6 + 0.6 * cloud);

  // Glowing nebulae: patches in the band, kept off the dust.
  float nebula = band * smoothstep(0.58, 0.78, fbm(uv * 2.4 + 40.0)) * (1.0 - lane);
  // The band's own colour drifts between its glow and cooler clouds.
  float cool = smoothstep(0.38, 0.72, fbm(uv * 1.3 + 21.0));
  // The empty sky isn't flat black: big soft patches of a deeper colour.
  float wash = clamp(0.2 + 0.9 * (fbm(uv * 0.9 + 50.0) - 0.3), 0.0, 1.0);

  float levels = 5.0;
  float dither = bayer4(pix);
  float qGlow = floor(clamp(glow * 0.85, 0.0, 1.0) * levels + dither) / levels;
  float qCore = floor(clamp(core, 0.0, 1.0) * 4.0 + dither) / 4.0;
  float qNeb = floor(clamp(nebula * 1.4, 0.0, 1.0) * 3.0 + dither) / 3.0;
  float qWash = floor(wash * 3.0 + dither) / 3.0;
  // Twilight: the sky deepens upward from the glow along the bottom, in steps like the rest.
  float up = pix.y / uRes.y;
  float qUp = floor(smoothstep(0.0, 0.9, up) * 6.0 + dither) / 6.0;
  vec3 col = mix(mix(uHorizon, uSky, mix(1.0, qUp, uDusk)), uTint, qWash * 0.85 * mix(1.0, qUp, uDusk));
  col = mix(col, mix(uBand, uCool, cool), qGlow * mix(0.75, 0.66, uDark));
  col = mix(col, uNebula, qNeb * 0.6);
  col = mix(col, uCore, qCore * 0.55);

  // Stars: thick in the band. By day (a star chart in ink) the faint ones are
  // lighter, so they don't read as dust.
  vec4 dim = starLayer(sp, pix, back, pole, 3.0, 0.16, band, false);
  vec4 big = starLayer(sp, pix, back, pole, 13.0, 0.22, band * 0.4, true);
  dim.a *= mix(0.55, 1.0, uDark);
  vec4 st = big.a > dim.a ? big : dim;
  // At twilight the stars only come out above the glow.
  st.a *= mix(1.0, smoothstep(0.12, 0.6, up), uDusk);
  col = mix(col, st.rgb, clamp(st.a, 0.0, 1.0));

  // A shooting star every so often: a short pixel streak, there and gone in under a second.
  float slot = floor(uTime / 7.0);
  float t = (uTime - slot * 7.0) / 0.85;
  if (t < 1.0 && hash(vec2(slot, 1.3)) > 0.35) {
    vec2 from = vec2(hash(vec2(slot, 2.1)) * uRes.x, uRes.y * (0.55 + 0.4 * hash(vec2(slot, 3.7))));
    vec2 way = normalize(vec2(hash(vec2(slot, 4.9)) > 0.5 ? 1.0 : -1.0, -0.45 - 0.4 * hash(vec2(slot, 5.3))));
    vec2 head = from + way * t * uRes.y * 0.45;
    vec2 off = pix + 0.5 - head;
    float behind = -dot(off, way);
    float side = abs(dot(off, vec2(-way.y, way.x)));
    if (side < 0.75 && behind > -0.5 && behind < 26.0) {
      float k = (1.0 - behind / 26.0) * sin(3.1416 * t);
      col = mix(col, uStar, clamp(k, 0.0, 1.0));
    }
  }

  gl_FragColor = vec4(col, 1.0);
}`;

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const luma = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// About 30 frames a second is plenty for a sky that moves this slowly, and halves the work.
const FRAME_MS = 1000 / 30;

export default function MilkyWay({ colors, still = false, pixel = 3 }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<(() => void) | null>(null);
  const colorsRef = useRef(colors);
  colorsRef.current = colors;

  useEffect(() => {
    const el = canvas.current;
    const box = host.current;
    if (!el || !box) return;
    const gl = el.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
    if (!gl) return;
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Stars background:', gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = u('uRes'), uTime = u('uTime'), uMouse = u('uMouse'), uDark = u('uDark'), uDusk = u('uDusk'), uHorizon = u('uHorizon');
    const uCols = { sky: u('uSky'), band: u('uBand'), core: u('uCore'), star: u('uStar'), tint: u('uTint'), cool: u('uCool'), nebula: u('uNebula') };

    let w = 1;
    let h = 1;
    const mouse = [-999, -999];
    const start = performance.now();
    const draw = () => {
      const c = colorsRef.current;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, (performance.now() - start) / 1000);
      gl.uniform2f(uMouse, mouse[0], mouse[1]);
      // Twilight's stars shine as they do at night, though its sky is lighter.
      gl.uniform1f(uDark, c.horizon || luma(c.sky) < 0.4 ? 1 : 0);
      for (const k of Object.keys(uCols) as (keyof typeof uCols)[]) gl.uniform3fv(uCols[k], rgb(c[k]));
      gl.uniform1f(uDusk, c.horizon ? 1 : 0);
      gl.uniform3fv(uHorizon, rgb(c.horizon ?? c.sky));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    paint.current = draw;
    const size = () => {
      const r = box.getBoundingClientRect();
      w = Math.max(1, Math.ceil(r.width / pixel));
      h = Math.max(1, Math.ceil(r.height / pixel));
      el.width = w;
      el.height = h;
      draw();
    };
    const ro = new ResizeObserver(size);
    ro.observe(box);
    size();

    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < FRAME_MS) return;
      last = now;
      draw();
    };
    const onMove = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      mouse[0] = (e.clientX - r.left) / (r.width / w);
      mouse[1] = h - (e.clientY - r.top) / (r.height / h);
    };
    if (!still) {
      raf = requestAnimationFrame(loop);
      window.addEventListener('pointermove', onMove, { passive: true });
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      ro.disconnect();
      paint.current = null;
      // Not loseContext(): the same canvas may be set up again (React runs effects twice in development).
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, [still, pixel]);

  // New colours (palette, light or dark) show at once, even when still.
  useEffect(() => {
    paint.current?.();
  }, [colors]);

  return (
    <div ref={host} className="milky-way">
      <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated' }} />
    </div>
  );
}
