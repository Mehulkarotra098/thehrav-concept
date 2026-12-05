/* The sea, drawn live by one fragment shader (no library). A ray meets the sea plane; layered swell
   and chop give the normals; the sky reflects by Fresnel; the sun (or the moon at night) lays a path of
   glitter; haze closes the horizon. The swell follows a slow breath: 4 s in, 6 s out.
   The page decides where the horizon and the sun sit on screen, so they land inside the letters.
   Rendered below device resolution (the letter edges come from the crisp SVG above it), paused off
   screen and when the tab is hidden. */

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform float uSwell; uniform float uHorizon;
uniform vec2 uLook; uniform vec2 uSun; uniform float uNight; uniform float uFwd; uniform float uLow;

vec3 SKY_TOP, SKY_MID, SKY_LOW, SUN_COL, DEEP, SHALLOW;
void palette(){
  // late afternoon over the Arabian sea (the Konkan coast faces west, so the sun goes down over the water)
  vec3 dT = vec3(0.34, 0.48, 0.60), dM = vec3(0.92, 0.70, 0.60), dL = vec3(0.98, 0.62, 0.40);
  vec3 dS = vec3(1.00, 0.80, 0.52), dD = vec3(0.035, 0.095, 0.150), dH = vec3(0.10, 0.23, 0.31);
  // night: a moon over the same water
  vec3 nT = vec3(0.04, 0.08, 0.15), nM = vec3(0.12, 0.19, 0.31), nL = vec3(0.28, 0.34, 0.47);
  vec3 nS = vec3(0.86, 0.90, 1.00), nD = vec3(0.03, 0.06, 0.10), nH = vec3(0.07, 0.13, 0.20);
  SKY_TOP = mix(dT, nT, uNight); SKY_MID = mix(dM, nM, uNight); SKY_LOW = mix(dL, nL, uNight);
  SUN_COL = mix(dS, nS, uNight); DEEP = mix(dD, nD, uNight); SHALLOW = mix(dH, nH, uNight);
}

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
}
float sea(vec2 p, float t){
  float h = 0.0;
  vec2 d1 = normalize(vec2(0.9, 0.45)), d2 = normalize(vec2(-0.6, 1.0)), d3 = normalize(vec2(0.2, 1.0));
  h += uSwell * 0.60 * sin(dot(p, d1) * 0.24 + t * 0.62);
  h += uSwell * 0.38 * sin(dot(p, d2) * 0.33 + t * 0.78);
  h += uSwell * 0.24 * sin(dot(p, d3) * 0.52 - t * 0.9);
  float a = 0.16; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  vec2 q = p * 0.35 + vec2(t * 0.25, t * 0.11);
  for (int i = 0; i < 5; i++){ h += a * (noise(q) - 0.5) * 2.0; q = m * q + t * 0.07; a *= 0.48; }
  return h;
}
vec3 skyCol(vec3 rd, vec3 sunDir){
  float y = max(rd.y, 0.0);
  vec3 c = mix(SKY_LOW, SKY_MID, smoothstep(0.0, 0.10, y));
  c = mix(c, SKY_TOP, smoothstep(0.08, 0.55, y));
  float s = max(dot(rd, sunDir), 0.0);
  c += SUN_COL * (pow(s, 8.0) * mix(0.16, 0.14, uNight) + pow(s, 90.0) * mix(0.22, 0.3, uNight));
  c += mix(vec3(1.0, 0.82, 0.55), vec3(0.92, 0.94, 1.0), uNight) * smoothstep(0.99955, 0.99985, s) * 0.75;
  if (uNight > 0.5) { // a few stars, fading toward the horizon haze
    vec2 g = rd.xz / max(rd.y, 0.05) * 60.0; vec2 cell = floor(g);
    float st = step(0.985, hash(cell)) * smoothstep(0.35, 0.0, length(fract(g) - 0.5)) * smoothstep(0.04, 0.3, y);
    c += vec3(0.75, 0.8, 0.9) * st * 0.7;
  }
  return c;
}
mat3 cam(float pitch, float yaw, out vec3 fw){
  fw = normalize(vec3(sin(yaw), sin(-pitch), -cos(yaw)));
  vec3 rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw);
  return mat3(rt, up, fw);
}
void main(){
  palette();
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float fov = 0.82;
  float pitch0 = atan((0.5 - uHorizon) * fov);
  vec3 fw0; mat3 c0 = cam(pitch0, 0.0, fw0);
  // the sun is pinned to a point on the unturned view, so pointer tilt moves the world, not the sun
  vec3 sunDir = normalize(fw0 + (uSun.x * c0[0] + uSun.y * c0[1]) * fov);
  vec3 fw; mat3 c = cam(pitch0 + uLook.y, uLook.x, fw);
  vec3 rd = normalize(fw + (uv.x * c[0] + uv.y * c[1]) * fov);
  vec3 ro = vec3(0.0, 2.2 - uLow, -uFwd);
  vec3 col;
  if (rd.y >= 0.0) {
    col = skyCol(rd, sunDir);
  } else {
    float dist = ro.y / -rd.y;
    vec3 pos = ro + rd * dist;
    float t = uTime;
    float e = 0.06 + dist * 0.004;
    float h0 = sea(pos.xz, t);
    vec3 n = normalize(vec3(sea(pos.xz - vec2(e, 0.0), t) - sea(pos.xz + vec2(e, 0.0), t), 2.0 * e * 1.6,
                            sea(pos.xz - vec2(0.0, e), t) - sea(pos.xz + vec2(0.0, e), t)));
    n = normalize(mix(n, vec3(0, 1, 0), smoothstep(30.0, 260.0, dist) * 0.85));
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 5.0) * 0.9 + 0.035;
    vec3 refl = skyCol(reflect(rd, n), sunDir) * 0.88;
    float crest = clamp(h0 * 0.4 + 0.45, 0.0, 1.0);
    vec3 water = mix(DEEP, SHALLOW, crest * 0.75);
    water += mix(vec3(0.08, 0.13, 0.14), vec3(0.01, 0.02, 0.03), uNight) * pow(crest, 3.0) * 0.5;
    col = mix(water, refl, fres);
    float spec = pow(max(dot(reflect(rd, n), sunDir), 0.0), mix(220.0, 160.0, uNight));
    col += SUN_COL * spec * mix(1.6, 1.5, uNight) * smoothstep(0.0, 0.04, -rd.y + 0.04);
    vec3 haze = skyCol(vec3(rd.x, 0.004, rd.z), sunDir);
    col = mix(col, haze, smoothstep(40.0, 420.0, dist));
  }
  col *= 1.0 - 0.14 * dot(uv * vec2(0.6, 0.9), uv * vec2(0.6, 0.9));
  float pk = max(col.r, max(col.g, col.b));
  col = mix(col, (1.0 - exp(-col * 1.35)) / (1.0 - exp(-1.35)) * 0.97, smoothstep(0.72, 1.5, pk));
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSea(canvas, opts = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(prog, n);
  const u = { res: U('uRes'), time: U('uTime'), swell: U('uSwell'), horizon: U('uHorizon'), look: U('uLook'), sun: U('uSun'), night: U('uNight'), fwd: U('uFwd'), low: U('uLow') };

  const calm = !!opts.calm;
  const state = { guided: false, look: [0, 0], lookTo: [0, 0], visible: true, raf: 0, t0: performance.now(), first: false, fly: 0,
    horizon: 0.5, sunPx: null, w: 1, h: 1 };
  const IN = 4, OUT = 6, CYCLE = IN + OUT;
  let breathStart = performance.now();
  gl.uniform1f(u.night, opts.night ? 1 : 0);

  function size() {
    const r = canvas.getBoundingClientRect();
    state.w = r.width; state.h = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * (r.width > 1200 ? 0.66 : 0.8);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }
  function breathAt(sec) {
    const c = ((sec % CYCLE) + CYCLE) % CYCLE;
    if (c < IN) return 0.5 - 0.5 * Math.cos(Math.PI * (c / IN));
    return 0.5 + 0.5 * Math.cos(Math.PI * ((c - IN) / OUT));
  }
  function draw(now) {
    const t = (now - state.t0) / 1000;
    const b = breathAt((now - breathStart) / 1000);
    const swell = (state.guided ? 0.55 : 0.75) + (state.guided ? 1.25 : 0.55) * b;
    state.look[0] += (state.lookTo[0] - state.look[0]) * 0.04; state.look[1] += (state.lookTo[1] - state.look[1]) * 0.04;
    const H = state.h, W = state.w;
    const sp = state.sunPx || [W * 0.72, H * state.horizon - H * 0.05];
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform1f(u.time, calm ? t * 0.45 : t * (state.guided ? 0.7 : 1));
    gl.uniform1f(u.swell, swell);
    gl.uniform1f(u.horizon, state.horizon);
    gl.uniform2f(u.sun, (sp[0] - W / 2) / H, (H / 2 - sp[1]) / H);
    gl.uniform2f(u.look, state.look[0], state.look[1]);
    gl.uniform1f(u.fwd, state.fly * 16 + t * 0.0);
    gl.uniform1f(u.low, state.fly * 0.45);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    opts.onBreath?.(b);
    if (!state.first) { state.first = true; opts.onFirstFrame?.(); }
  }
  function frame(now) { state.raf = 0; if (!state.visible || document.hidden) return; draw(now); state.raf = requestAnimationFrame(frame); }
  const start = () => { if (!state.raf && state.visible && !document.hidden) state.raf = requestAnimationFrame(frame); };
  const stop = () => { if (state.raf) cancelAnimationFrame(state.raf); state.raf = 0; };

  size(); start();
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([e]) => { state.visible = e.isIntersecting; state.visible ? start() : stop(); }, { rootMargin: '100px' }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  if (!calm && matchMedia('(pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => { state.lookTo = [(e.clientX / innerWidth - 0.5) * 0.07, (e.clientY / innerHeight - 0.5) * -0.02]; }, { passive: true });
  }
  return {
    guide(on) { state.guided = on; breathStart = performance.now(); },
    // horizon: fraction of the canvas height from the top; sun: [x, y] in CSS px inside the canvas
    frame(horizon, sunPx) { state.horizon = horizon; state.sunPx = sunPx; },
    fly(p) { state.fly = p; },
  };
}
