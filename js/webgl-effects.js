'use strict';

// === WEBGL SHADER OVERLAY (REALISTIC FLAME & SMOKE) ===
class ShaderEffectOverlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    this.emitters = new Map(); // midi -> { x, w, colorRgb, intensity, seed, active }
    this.program = null;
    this.uniforms = {};
    if (this.gl) this._init();
  }

  _init() {
    const gl = this.gl;
    const vsSrc = `
      attribute vec2 a_pos;
      varying vec2 v_uv;
      void main() {
        v_uv = a_pos * 0.5 + 0.5;
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;
    const fsSrc = `
      precision mediump float;
      varying vec2 v_uv;
      uniform vec2 u_res;
      uniform float u_time;
      uniform int u_mode; // 0 = flame, 1 = smoke
      uniform int u_count;
      uniform vec4 u_emitters[20]; // xNorm, wNorm, intensity, seed
      uniform vec3 u_colors[20];
      uniform float u_rise[20];

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        if (u_mode == 2) {
          // === WISPS HORIZON FOG & LUMINOUS SMOKE STRIP ===
          if (v_uv.y > 0.26) {
            gl_FragColor = vec4(0.0);
            return;
          }
          float aspect = u_res.x / max(1.0, u_res.y);
          vec2 iso = vec2(v_uv.x * aspect, v_uv.y) * 16.0;
          vec2 curl = vec2(
            fbm(iso + vec2(u_time * 0.18, -u_time * 0.45)) - 0.5,
            fbm(iso + vec2(3.7, -u_time * 0.55)) - 0.5
          );
          float fogNoise = fbm(iso * 1.4 + curl * 1.6 - vec2(u_time * 0.12, u_time * 0.72));
          float baseGlow = exp(-v_uv.y * 55.0) * 0.42;
          float wispyFog = smoothstep(0.32, 0.78, fogNoise) * exp(-v_uv.y * 24.0) * 0.36;

          vec3 boostCol = vec3(0.0);
          float boostA = 0.0;
          for (int i = 0; i < 20; i++) {
            if (i >= u_count) break;
            vec4 em = u_emitters[i];
            float dx = v_uv.x - em.x;
            float fw = max(0.012, em.y);
            if (abs(dx) > fw * 3.5) continue;
            float local = exp(-abs(dx) / (fw * 1.35)) * exp(-v_uv.y * 18.0) * em.z;
            float localSmoke = local * (0.35 + 0.85 * fogNoise) * 0.55;
            boostCol += mix(vec3(0.95, 0.96, 1.0), u_colors[i], 0.35) * localSmoke;
            boostA += localSmoke;
          }

          float topFade = smoothstep(0.24, 0.04, v_uv.y);
          float a = clamp(baseGlow + wispyFog + boostA, 0.0, 0.85) * topFade;
          vec3 col = (vec3(0.86, 0.88, 1.0) * (baseGlow + wispyFog) + boostCol) * topFade;
          gl_FragColor = vec4(col, a);
          return;
        }

        if (u_count == 0) {
          gl_FragColor = vec4(0.0);
          return;
        }

        float maxH = (u_mode == 0) ? 0.58 : 0.68;
        if (v_uv.y > maxH) {
          gl_FragColor = vec4(0.0);
          return;
        }

        vec3 totalCol = vec3(0.0);
        float totalAlpha = 0.0;

        for (int i = 0; i < 20; i++) {
          if (i >= u_count) break;
          vec4 em = u_emitters[i];
          float fx = em.x;
          float fw = max(0.012, em.y);
          float inten = em.z;
          float seed = em.w;

          float maxDx = fw * ((u_mode == 0) ? 2.8 : 4.2);
          float dx = v_uv.x - fx;
          if (abs(dx) > maxDx) continue;
          float rise = u_rise[i];

          // Per-key organic varying height (no flat ceiling)
          float hRand = 0.65 + 0.75 * hash(vec2(seed, 3.17));
          float hPulse = 0.85 + 0.30 * sin(u_time * 3.1 + seed * 1.7);

          if (u_mode == 0) {
            // === VOLUMETRIC TURBULENT FLAME ===
            float emH = (0.18 + inten * 0.24) * hRand * hPulse * smoothstep(0.0, 0.22, rise);
            float yNorm = v_uv.y / max(0.02, emH);
            if (yNorm > 1.35) continue;

            vec2 p = vec2((dx / fw) * 1.1, yNorm * 2.5);
            float t = u_time * 4.1 + seed;
            float n1 = fbm(p + vec2(0.0, -t));
            float n2 = fbm(p * 2.1 + vec2((n1 - 0.5) * 1.3, -t * 1.4));

            float sway = (n1 - 0.5) * 0.85 * yNorm;
            float taper = mix(1.1, 0.12, clamp(yNorm * 0.85, 0.0, 1.0));
            float shape = 1.0 - smoothstep(0.0, taper, abs((dx / fw) - sway));

            // Noise-warped tip cutoff so every tongue licks to a different height
            float warpedY = yNorm - (n2 - 0.35) * 0.55;
            float heightFade = 1.0 - smoothstep(0.10, 1.05, warpedY);
            float heat = shape * heightFade * (0.42 + 1.15 * n2) * inten;
            heat = clamp(heat * 1.5, 0.0, 1.0);

            if (heat > 0.02) {
              vec3 baseTint = mix(vec3(1.0, 0.24, 0.03), u_colors[i], 0.30);
              vec3 col = mix(baseTint, vec3(1.0, 0.64, 0.10), smoothstep(0.16, 0.56, heat));
              col = mix(col, vec3(1.0, 0.98, 0.88), smoothstep(0.60, 0.90, heat));
              float a = smoothstep(0.03, 0.38, heat) * 0.94;
              totalCol += col * a;
              totalAlpha = max(totalAlpha, a);
            }
          } else {
            // === ISOTROPIC RISING CURLING SMOKE ===
            float emH = (0.28 + 0.22 * hRand) * rise;
            float yNorm = v_uv.y / max(0.015, emH);
            if (yNorm >= 1.0) continue;

            float aspect = u_res.x / max(1.0, u_res.y);
            vec2 iso = vec2(dx * aspect, v_uv.y) * 14.0;
            float t = u_time * 0.95 + seed;
            vec2 curl = vec2(
              fbm(iso + vec2(0.0, -t * 0.7)) - 0.5,
              fbm(iso + vec2(5.2, -t * 0.8)) - 0.5
            );
            float plume = fbm(iso * 1.45 + curl * 2.1 - vec2(0.0, t * 1.15));

            float spread = 0.75 + yNorm * 1.75;
            float sway = curl.x * 0.85 * yNorm;
            float radial = 1.0 - smoothstep(0.0, spread, abs((dx / fw) - sway));
            float topSoft = 1.0 - smoothstep(0.18, 0.98, yNorm);
            float vFade = smoothstep(0.0, 0.06, yNorm) * topSoft * topSoft;
            float density = radial * vFade * smoothstep(0.26, 0.78, plume) * inten * 0.55;

            if (density > 0.008) {
              vec3 smokeBase = mix(vec3(0.45, 0.48, 0.52), u_colors[i] * 0.35 + vec3(0.42), (1.0 - yNorm) * 0.45);
              vec3 smokeLit = mix(smokeBase, vec3(0.86, 0.89, 0.92), plume * 0.65);
              totalCol += smokeLit * density;
              totalAlpha = clamp(totalAlpha + density, 0.0, 0.72);
            }
          }
        }

        gl_FragColor = vec4(totalCol, totalAlpha);
      }
    `;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.program = prog;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.uniforms = {
      res: gl.getUniformLocation(prog, 'u_res'),
      time: gl.getUniformLocation(prog, 'u_time'),
      mode: gl.getUniformLocation(prog, 'u_mode'),
      count: gl.getUniformLocation(prog, 'u_count'),
      emitters: gl.getUniformLocation(prog, 'u_emitters'),
      colors: gl.getUniformLocation(prog, 'u_colors'),
      rise: gl.getUniformLocation(prog, 'u_rise')
    };

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  trigger(midi, xNorm, wNorm, colorHex) {
    let em = this.emitters.get(midi);
    const [r, g, b] = hexToRgb(colorHex);
    if (!em) {
      em = {
        x: xNorm,
        w: wNorm,
        color: [r / 255, g / 255, b / 255],
        intensity: 0.25,
        rise: 0.04,
        seed: (midi * 13.37) % 100,
        active: true
      };
      this.emitters.set(midi, em);
    } else {
      em.x = xNorm;
      em.w = wNorm;
      em.color = [r / 255, g / 255, b / 255];
      em.active = true;
    }
  }

  beginFrame() {
    for (const em of this.emitters.values()) {
      em.active = false;
    }
  }

  render(dt, nowSec, mode) {
    if (!this.gl || !this.program) return;
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);

    if (mode !== 'flame' && mode !== 'smoke' && mode !== 'wisps') {
      this.emitters.clear();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }

    const emitterArr = this._emitterArr || (this._emitterArr = new Float32Array(20 * 4));
    const colorArr = this._colorArr || (this._colorArr = new Float32Array(20 * 3));
    const riseArr = this._riseArr || (this._riseArr = new Float32Array(20));
    emitterArr.fill(0);
    colorArr.fill(0);
    riseArr.fill(0);
    let count = 0;

    for (const [midi, em] of this.emitters.entries()) {
      if (em.active) {
        em.intensity = Math.min(1.0, em.intensity + dt * 7.5);
        em.rise = Math.min(1.0, em.rise + dt * (mode === 'flame' ? 4.5 : 1.05));
      } else {
        em.intensity -= dt * (mode === 'flame' ? 2.6 : (mode === 'wisps' ? 3.2 : 1.3));
        em.rise = Math.min(1.15, em.rise + dt * 0.45);
        if (em.intensity <= 0.01) {
          this.emitters.delete(midi);
          continue;
        }
      }
      if (count < 20) {
        emitterArr[count * 4 + 0] = em.x;
        emitterArr[count * 4 + 1] = em.w;
        emitterArr[count * 4 + 2] = em.intensity;
        emitterArr[count * 4 + 3] = em.seed;
        colorArr[count * 3 + 0] = em.color[0];
        colorArr[count * 3 + 1] = em.color[1];
        colorArr[count * 3 + 2] = em.color[2];
        riseArr[count] = em.rise;
        count++;
      }
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (count === 0 && mode !== 'wisps') return;

    gl.useProgram(this.program);
    gl.uniform2f(this.uniforms.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uniforms.time, nowSec);
    gl.uniform1i(this.uniforms.mode, mode === 'flame' ? 0 : (mode === 'smoke' ? 1 : 2));
    gl.uniform1i(this.uniforms.count, count);
    gl.uniform4fv(this.uniforms.emitters, emitterArr);
    gl.uniform3fv(this.uniforms.colors, colorArr);
    gl.uniform1fv(this.uniforms.rise, riseArr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

const shaderOverlay = new ShaderEffectOverlay(fxCanvas);
let lastFrameMs = performance.now();

