// WebGL2 post pipeline: linear-light bloom chain + final grade
// (zoom/directional blur, chromatic aberration, glitch, vignette, sRGB encode, 30 Hz film grain).
import { make } from './canvas.js';

const VS = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const HEAD = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uTexel;
vec3 s(vec2 d){ return texture(uSrc, vUv + d * uTexel).rgb; }
`;

const FS_PREFILTER = HEAD + `
uniform float uThreshold, uKnee, uGain;
void main(){
  vec3 c = (s(vec2(-1.0,-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)) + s(vec2(1.0,1.0))) * 0.25 * uGain;
  float br = max(c.r, max(c.g, c.b));
  float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  float kg = rq * rq / (4.0 * uKnee + 1e-4);
  float contrib = max(kg, br - uThreshold) / max(br, 1e-4);
  o = vec4(min(c * contrib, vec3(48.0)), 1.0);
}`;

const FS_DOWN = HEAD + `
void main(){ o = vec4((s(vec2(-1.0,-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)) + s(vec2(1.0,1.0))) * 0.25, 1.0); }`;

const FS_UP = HEAD + `
uniform float uRadius;
void main(){
  vec3 c = s(vec2(-1.0,-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)) + s(vec2(1.0,1.0));
  c += 2.0 * (s(vec2(0.0,-1.0)) + s(vec2(0.0,1.0)) + s(vec2(-1.0,0.0)) + s(vec2(1.0,0.0)));
  c += 4.0 * s(vec2(0.0));
  o = vec4(c / 16.0, 1.0);
}`;

const FS_FINAL = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uScene, uBloom;
uniform vec2 uRes, uDir;
uniform vec3 uFlash;
uniform float uFrame, uFlip, uN, uZoom, uCA, uBloomAmt, uExposure, uSat, uContrast, uLift, uGrain, uVig, uGlitch, uFade, uHue;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 hue(vec3 c, float a){
  const vec3 k = vec3(0.57735);
  float cs = cos(a), sn = sin(a);
  return c * cs + cross(k, c) * sn + k * dot(k, c) * (1.0 - cs);
}
void main(){
  vec2 uv = vUv;
  if (uFlip > 0.5) uv.y = 1.0 - uv.y;
  vec2 d = uv - 0.5;
  if (uGlitch > 0.0005) {
    float fr = floor(uFrame * 0.5);
    float row = floor(uv.y * 40.0);
    float r1 = hash21(vec2(row + 0.13, fr));
    float r2 = hash21(vec2(row * 1.37 + 5.0, fr + 11.0));
    float on = step(1.0 - uGlitch * 0.55, r2);
    uv.x += (r1 - 0.5) * on * (0.04 + 0.28 * uGlitch);
  }
  vec2 gd = uv - 0.5;
  vec2 da = vec2(d.x * uRes.x / uRes.y, d.y);
  float r2 = dot(da, da);
  vec2 off = gd * (uCA * r2);
  vec3 acc = vec3(0.0);
  if (uCA > 0.00001) {
    for (int i = 0; i < 32; i++) {
      if (float(i) >= uN) break;
      float t = (float(i) + 0.5) / uN - 0.5;
      vec2 uvi = 0.5 + gd * (1.0 + uZoom * t * 2.0) + uDir * t;
      acc += vec3(texture(uScene, uvi + off).r, texture(uScene, uvi).g, texture(uScene, uvi - off).b);
    }
  } else {
    for (int i = 0; i < 32; i++) {
      if (float(i) >= uN) break;
      float t = (float(i) + 0.5) / uN - 0.5;
      vec2 uvi = 0.5 + gd * (1.0 + uZoom * t * 2.0) + uDir * t;
      acc += texture(uScene, uvi).rgb;
    }
  }
  vec3 col = acc / uN;
  col = col * uExposure + texture(uBloom, uv).rgb * uBloomAmt + uFlash;
  col = max(col, 0.0);
  if (uHue != 0.0) col = hue(col, uHue);
  col = mix(vec3(dot(col, LUMA)), col, uSat);
  // contrast as a power curve about mid grey: strong in the mids, gentle at both ends (no crushed blacks)
  col = 0.18 * pow(col / 0.18 + 1e-6, vec3(uContrast));
  float v = smoothstep(1.45, 0.2, length(da) * 1.2);
  col *= mix(1.0, v, uVig);
  vec3 enc = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), col));
  enc = clamp(enc, 0.0, 1.0);
  enc = enc * (1.0 - uLift) + uLift * vec3(0.95, 0.93, 0.9);
  // 30 Hz white-noise grain (hash on pixel coordinates), strongest in the shadows where it also dithers
  float fr = mod(floor(uFrame * 0.5), 1024.0);
  vec2 goff = fract(fr * vec2(0.7548776662, 0.5698402909)) * 100.0;
  vec2 gp = uv * uRes + goff;
  float n = hash21(gp) + hash21(gp.yx * 1.37 + 3.1) - 1.0;
  float lum = dot(enc, LUMA);
  enc += n * uGrain * (0.55 + 0.45 * (1.0 - abs(lum * 2.0 - 1.0)));
  o = vec4(clamp(enc, 0.0, 1.0) * uFade, 1.0);
}`;

export const BASE_FX = () => ({
  bloom: 0.5, threshold: 0.72, knee: 0.35, ca: 0, grain: 0.028, vig: 0.26,
  zoom: 0, dirX: 0, dirY: 0, n: 1, flash: [0, 0, 0], glitch: 0,
  sat: 1, contrast: 1.06, exposure: 1, lift: 0, fade: 1, hue: 0,
});

// Blend two parameter sets across a transition window: numbers and the per-channel `flash` lerp.
// `n` (blur sample count) takes the larger value — the shader divides by it, and a fraction would over-expose.
export function mixFx(a, b, t) {
  const out = {};
  for (const k in a) {
    const x = a[k], y = b[k];
    out[k] = Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * t) : x + (y - x) * t;
  }
  out.n = Math.max(a.n, b.n);
  return out;
}

export function createPost(W, H, { flip = false } = {}) {
  const canvas = make(W, H);
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance',
  });
  if (!gl) {
    const c2 = canvas.getContext('2d');
    return {
      canvas, gl: null,
      render: (src) => c2.drawImage(src, 0, 0),
      grab: () => new Uint8Array(c2.getImageData(0, 0, W, H).data.buffer),
      renderer: 'none (WebGL2 unavailable)',
    };
  }

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(sh));
    return sh;
  };
  const program = (fs) => {
    const pr = gl.createProgram();
    gl.attachShader(pr, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(pr));
    const u = {};
    const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(pr, i);
      u[info.name] = gl.getUniformLocation(pr, info.name);
    }
    return { pr, u };
  };
  const P = { pre: program(FS_PREFILTER), down: program(FS_DOWN), up: program(FS_UP), fin: program(FS_FINAL) };

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const target = (w, h, internal, format, type) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  };
  const sceneTex = target(W, H, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE).tex;
  const LEVELS = 5;
  const lv = [];
  for (let i = 0; i < LEVELS; i++) lv.push(target(W >> (i + 1), H >> (i + 1), gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT));

  const bindTex = (unit, tex) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  };
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  function render(src, fx, frame) {
    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);
    // scene upload (sRGB-decoded on sample)
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, src);

    // prefilter → half res
    gl.useProgram(P.pre.pr);
    gl.uniform1i(P.pre.u.uSrc, 0);
    bindTex(0, sceneTex);
    gl.uniform2f(P.pre.u.uTexel, 1 / W, 1 / H);
    gl.uniform1f(P.pre.u.uThreshold, fx.threshold);
    gl.uniform1f(P.pre.u.uKnee, fx.knee);
    gl.uniform1f(P.pre.u.uGain, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, lv[0].fb);
    gl.viewport(0, 0, lv[0].w, lv[0].h);
    draw();

    // downsample
    gl.useProgram(P.down.pr);
    gl.uniform1i(P.down.u.uSrc, 0);
    for (let i = 0; i < LEVELS - 1; i++) {
      bindTex(0, lv[i].tex);
      gl.uniform2f(P.down.u.uTexel, 1 / lv[i].w, 1 / lv[i].h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, lv[i + 1].fb);
      gl.viewport(0, 0, lv[i + 1].w, lv[i + 1].h);
      draw();
    }
    // upsample (additive tent)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(P.up.pr);
    gl.uniform1i(P.up.u.uSrc, 0);
    for (let i = LEVELS - 2; i >= 0; i--) {
      bindTex(0, lv[i + 1].tex);
      gl.uniform2f(P.up.u.uTexel, 1 / lv[i + 1].w, 1 / lv[i + 1].h);
      gl.uniform1f(P.up.u.uRadius, 1.0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, lv[i].fb);
      gl.viewport(0, 0, lv[i].w, lv[i].h);
      draw();
    }
    gl.disable(gl.BLEND);

    // final composite → screen
    const u = P.fin.u;
    gl.useProgram(P.fin.pr);
    gl.uniform1i(u.uScene, 0);
    gl.uniform1i(u.uBloom, 1);
    bindTex(0, sceneTex);
    bindTex(1, lv[0].tex);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform2f(u.uDir, fx.dirX, fx.dirY);
    gl.uniform3f(u.uFlash, fx.flash[0], fx.flash[1], fx.flash[2]);
    gl.uniform1f(u.uFrame, frame);
    gl.uniform1f(u.uFlip, flip ? 1 : 0);
    gl.uniform1f(u.uN, fx.n);
    gl.uniform1f(u.uZoom, fx.zoom);
    gl.uniform1f(u.uCA, fx.ca);
    gl.uniform1f(u.uBloomAmt, fx.bloom);
    gl.uniform1f(u.uExposure, fx.exposure);
    gl.uniform1f(u.uSat, fx.sat);
    gl.uniform1f(u.uContrast, fx.contrast);
    gl.uniform1f(u.uLift, fx.lift);
    gl.uniform1f(u.uGrain, fx.grain);
    gl.uniform1f(u.uVig, fx.vig);
    gl.uniform1f(u.uGlitch, fx.glitch);
    gl.uniform1f(u.uFade, fx.fade);
    gl.uniform1f(u.uHue, fx.hue);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    draw();
    gl.bindVertexArray(null);
  }

  // Raw RGBA, top-down (valid in flip mode, which is how the capture page runs).
  const buf = new Uint8Array(W * H * 4);
  function grab() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return buf;
  }

  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  return { canvas, gl, render, grab, renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'webgl2' };
}
