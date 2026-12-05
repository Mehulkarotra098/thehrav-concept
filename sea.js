/* G1 · The breathing sea. A live dawn sea drawn by one fragment shader (no library):
   ray → sea plane, layered swell for the normals, Fresnel sky reflection, a sun-glitter path,
   haze to the horizon. The swell height follows a slow breath (4 s in, 6 s out).
   One canvas, rendered at a capped resolution, paused off screen and when the tab is hidden. */

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform float uSwell; uniform float uHorizon;
uniform vec2 uLook; uniform float uSunX;

// palette: dawn sky over the Konkan sea (matches the site tokens)
const vec3 SKY_TOP  = vec3(0.62, 0.73, 0.80);
const vec3 SKY_MID  = vec3(0.92, 0.84, 0.78);
const vec3 SKY_LOW  = vec3(0.99, 0.80, 0.62);
const vec3 SUN_COL  = vec3(1.00, 0.86, 0.62);
const vec3 DEEP     = vec3(0.035, 0.095, 0.150);
const vec3 SHALLOW  = vec3(0.10, 0.23, 0.31);

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
}
// sea height: long swells (breath-driven) plus finer chop
float sea(vec2 p, float t){
  float h = 0.0;
  vec2 d1 = normalize(vec2(0.9, 0.45)), d2 = normalize(vec2(-0.6, 1.0)), d3 = normalize(vec2(0.2, 1.0));
  h += uSwell * 0.60 * sin(dot(p, d1) * 0.24 + t * 0.62);
  h += uSwell * 0.38 * sin(dot(p, d2) * 0.33 + t * 0.78);
  h += uSwell * 0.24 * sin(dot(p, d3) * 0.52 - t * 0.9);
  float a = 0.16, f = 0.55; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  vec2 q = p * 0.35 + vec2(t * 0.25, t * 0.11);
  for (int i = 0; i < 5; i++){ h += a * (noise(q) - 0.5) * 2.0; q = m * q + t * 0.07; a *= 0.48; }
  return h;
}
vec3 skyCol(vec3 rd, vec3 sunDir){
  float y = max(rd.y, 0.0);
  vec3 c = mix(SKY_LOW, SKY_MID, smoothstep(0.0, 0.10, y));
  c = mix(c, SKY_TOP, smoothstep(0.08, 0.55, y));
  float s = max(dot(rd, sunDir), 0.0);
  c += SUN_COL * (pow(s, 8.0) * 0.16 + pow(s, 90.0) * 0.22);
  c += vec3(1.0, 0.93, 0.80) * smoothstep(0.99955, 0.99985, s) * 0.9; // the sun disc, soft through the haze
  return c;
}
void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  // camera: low over the water; pitch puts the horizon at uHorizon (fraction from the top)
  float fov = 0.82;
  float pitch = atan((0.5 - uHorizon) * fov) + uLook.y; // positive looks down; horizon lands at uHorizon
  vec3 ro = vec3(0.0, 2.2, 0.0);
  float yaw = uLook.x;
  vec3 fw = normalize(vec3(sin(yaw), sin(-pitch), -cos(yaw)));
  vec3 rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw);
  vec3 rd = normalize(fw + (uv.x * rt + uv.y * up) * fov);
  vec3 sunDir = normalize(vec3(uSunX, 0.075, -1.0));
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
    n = normalize(mix(n, vec3(0, 1, 0), smoothstep(30.0, 260.0, dist) * 0.85)); // calmer toward the horizon
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 5.0) * 0.9 + 0.035;
    vec3 refl = skyCol(reflect(rd, n), sunDir) * 0.88;
    float crest = clamp(h0 * 0.4 + 0.45, 0.0, 1.0);
    vec3 water = mix(DEEP, SHALLOW, crest * 0.75);
    water += vec3(0.08, 0.13, 0.14) * pow(crest, 3.0) * 0.5; // light through the crests
    col = mix(water, refl, fres);
    float spec = pow(max(dot(reflect(rd, n), sunDir), 0.0), 220.0);
    col += SUN_COL * spec * 1.6 * smoothstep(0.0, 0.04, -rd.y + 0.04);
    // haze into the horizon
    vec3 haze = skyCol(vec3(rd.x, 0.004, rd.z), sunDir);
    col = mix(col, haze, smoothstep(40.0, 420.0, dist));
  }
  // gentle vignette and output gamma
  col *= 1.0 - 0.18 * dot(uv * vec2(0.6, 0.9), uv * vec2(0.6, 0.9));
  // roll off only the highlights (sun, glitter) so the dawn colours stay true
  float pk = max(col.r, max(col.g, col.b));
  col = mix(col, (1.0 - exp(-col * 1.35)) / (1.0 - exp(-1.35)) * 0.97, smoothstep(0.72, 1.5, pk));
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSea(canvas, opts = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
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
  const u = { res: U('uRes'), time: U('uTime'), swell: U('uSwell'), horizon: U('uHorizon'), look: U('uLook'), sunX: U('uSunX') };

  const calm = !!opts.calm;
  const state = { breath: 0, guided: false, look: [0, 0], lookTo: [0, 0], visible: true, raf: 0, t0: performance.now(), firstFrame: null };
  const IN = 4, OUT = 6, CYCLE = IN + OUT;
  let breathStart = performance.now();

  function size() {
    const r = canvas.getBoundingClientRect();
    // render below device resolution: a soft sea needs fewer pixels, and it keeps phones at 60 fps
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * (r.width > 1200 ? 0.72 : 0.85);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    const portrait = r.height > r.width;
    gl.uniform1f(u.horizon, portrait ? 0.40 : 0.46);
    gl.uniform1f(u.sunX, portrait ? 0.10 : 0.26);
  }
  // breath curve: rise over IN seconds, fall over OUT seconds (eased), 0..1
  function breathAt(sec) {
    const c = ((sec % CYCLE) + CYCLE) % CYCLE;
    if (c < IN) { const x = c / IN; return 0.5 - 0.5 * Math.cos(Math.PI * x); }
    const x = (c - IN) / OUT; return 0.5 + 0.5 * Math.cos(Math.PI * x);
  }
  function frame(now) {
    state.raf = 0;
    if (!state.visible) return;
    const t = (now - state.t0) / 1000;
    const b = breathAt((now - breathStart) / 1000);
    state.breath = b;
    const swell = (state.guided ? 0.55 : 0.75) + (state.guided ? 1.25 : 0.55) * b;
    state.look[0] += (state.lookTo[0] - state.look[0]) * 0.04; state.look[1] += (state.lookTo[1] - state.look[1]) * 0.04;
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform1f(u.time, calm ? t * 0.5 : t * (state.guided ? 0.7 : 1));
    gl.uniform1f(u.swell, swell);
    gl.uniform2f(u.look, state.look[0], state.look[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!state.firstFrame) { state.firstFrame = now; opts.onFirstFrame?.(); }
    opts.onBreath?.(b);
    state.raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!state.raf && state.visible && !document.hidden) state.raf = requestAnimationFrame(frame); };
  const stop = () => { if (state.raf) cancelAnimationFrame(state.raf); state.raf = 0; };

  size(); start();
  const ro = new ResizeObserver(() => { size(); }); ro.observe(canvas);
  new IntersectionObserver(([e]) => { state.visible = e.isIntersecting; state.visible ? start() : stop(); }, { rootMargin: '80px' }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  if (!calm && matchMedia('(pointer: fine)').matches) {
    // pointer tilt: a few degrees of camera turn, never scroll-linked
    window.addEventListener('pointermove', (e) => { state.lookTo = [(e.clientX / innerWidth - 0.5) * 0.08, (e.clientY / innerHeight - 0.5) * -0.025]; }, { passive: true });
  }
  return {
    guide(on) { state.guided = on; breathStart = performance.now(); },
    restartBreath() { breathStart = performance.now(); },
    get breath() { return state.breath; },
  };
}
