// Corner shading: the inside of a thing drawn darker than its outside, so a sink bowl, a cubby
// or the gap behind a door reads as deep. The faces are drawn in three flat tones (top, front,
// side), which say which way a face turns and nothing of how far in it is.
//
// Screen-space ambient occlusion, worked out only once the camera rests: a frame while orbiting
// is what it was. The answer is kept as one picture of how dark each pixel is and laid over
// every frame after, so a hover or a selection does not drop it, until the camera or the model
// changes. Loaded when first needed (engine.ts), never at start.
import * as THREE from "three";

/** Passes averaged into the picture; each has its own sub-pixel shift and its own turn of the taps. */
export const PASSES = 16;
const TAPS = 14;
/** How far round a point looks for what stands over it, metres: near (a crease, a door's gap) and
 * far (a sink bowl, a cubby). Passes take turns. */
const NEAR = 0.045;
const FAR = 0.3;
/** How dark the darkest corner may go: 0 is black. */
const FLOOR = 0.22;

const GBUF_VERT = /* glsl */ `
#include <common>
#include <clipping_planes_pars_vertex>
varying vec3 vPos;
varying vec3 vNormal;
void main() {
  #include <begin_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vPos = mvPosition.xyz;
#ifdef SMOOTH_NORMALS
  vNormal = normalMatrix * normal;
#endif
}`;

// The face's normal (eye space; a round's facets share theirs, so none shows) and the eye depth. Alpha says a face is there, and which way
// its normal's z goes (1 toward the eye, 2 away: only at the rim of a wide perspective view).
const GBUF_FRAG = /* glsl */ `
#include <common>
#include <clipping_planes_pars_fragment>
uniform bool uPersp;
varying vec3 vPos;
varying vec3 vNormal;
void main() {
  #include <clipping_planes_fragment>
#ifdef SMOOTH_NORMALS
  vec3 n = normalize(vNormal);
#else
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
#endif
  if (uPersp ? dot(n, vPos) > 0.0 : n.z < 0.0) n = -n;
  gl_FragColor = vec4(n.xy, vPos.z, n.z < 0.0 ? 2.0 : 1.0);
}`;

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const SHADE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uG;
uniform vec2 uSize;
uniform mat4 uProj;
uniform bool uPersp;
uniform float uRadius;
uniform float uTurn;
uniform float uBlend;
varying vec2 vUv;

vec3 eyePoint(vec2 uv, float z) {
  vec2 ndc = uv * 2.0 - 1.0;
  if (uPersp) return vec3(-z * (ndc + uProj[2].xy) / vec2(uProj[0][0], uProj[1][1]), z);
  return vec3((ndc - uProj[3].xy) / vec2(uProj[0][0], uProj[1][1]), z);
}

void main() {
  vec4 g = texture2D(uG, vUv);
  float lit = 1.0;
  if (g.a > 0.5) {
    vec3 p = eyePoint(vUv, g.z);
    vec3 n = vec3(g.xy, sqrt(max(0.0, 1.0 - dot(g.xy, g.xy))) * (g.a > 1.5 ? -1.0 : 1.0));
    float perMetre = 0.5 * uSize.y * uProj[1][1] / (uPersp ? max(-g.z, 1e-4) : 1.0);
    float reach = min(uRadius * perMetre, 0.3 * uSize.y);
    if (reach > 1.5) {
      // A turn of its own for every pixel and pass: what is left of it averages out over the passes.
      float turn = uTurn + 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float bias = 0.0004 + 0.0002 * abs(g.z);
      float sum = 0.0;
      for (int i = 0; i < ${TAPS}; i++) {
        float a = (float(i) + 0.5) / ${TAPS}.0;
        float w = turn + a * 6.2831853 * 5.0;
        vec2 uv = vUv + vec2(cos(w), sin(w)) * (reach * a) / uSize;
        vec4 q = texture2D(uG, uv);
        if (q.a < 0.5 || uv != clamp(uv, 0.0, 1.0)) continue;
        vec3 v = eyePoint(uv, q.z) - p;
        float vv = dot(v, v);
        float over = max(0.0, dot(v, n) - bias) / sqrt(vv + 1e-8);
        sum += over * max(0.0, 1.0 - vv / (uRadius * uRadius));
      }
      lit = 1.0 - sum * 3.4 / ${TAPS}.0;
    }
  }
  gl_FragColor = vec4(vec3(clamp(lit, 0.0, 1.0)), uBlend);
}`;

const LAY_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uShade;
uniform float uFade;
varying vec2 vUv;
void main() {
  float s = texture2D(uShade, vUv).r;
  gl_FragColor = vec4(vec3(mix(1.0, mix(${FLOOR}, 1.0, s), uFade)), 1.0);
}`;

/** A machine that draws without a graphics chip (a test runner, a remote desktop) is left alone. */
export function softwareDrawn(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** Pass `i`'s shift within a pixel, -0.5 to 0.5 each way (Halton 2, 3). */
export function shiftOf(i: number): [number, number] {
  const halton = (n: number, b: number) => {
    let f = 1;
    let r = 0;
    for (let k = n + 1; k > 0; k = Math.floor(k / b)) {
      f /= b;
      r += f * (k % b);
    }
    return r;
  };
  return [halton(i, 2) - 0.5, halton(i, 3) - 0.5];
}

export class CornerShade {
  private w = 0;
  private h = 0;
  private done = 0;
  private gbuf: THREE.WebGLRenderTarget | null = null;
  private sum: THREE.WebGLRenderTarget | null = null;
  private model: THREE.Group | null = null;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private persp = { value: true };
  private shade = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    fragmentShader: SHADE_FRAG,
    uniforms: { uG: { value: null }, uSize: { value: new THREE.Vector2() }, uProj: { value: new THREE.Matrix4() }, uPersp: this.persp, uRadius: { value: FAR }, uTurn: { value: 0 }, uBlend: { value: 1 } },
    transparent: true,
    blending: THREE.NormalBlending,
    depthTest: false,
    depthWrite: false,
  });
  private lay = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    fragmentShader: LAY_FRAG,
    uniforms: { uShade: { value: null }, uFade: { value: 1 } },
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
  });

  constructor(private renderer: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false;
  }

  /** The graphics chip can hold what this needs (a picture of real numbers). */
  static able(renderer: THREE.WebGLRenderer): boolean {
    return !!renderer.getContext().getExtension("EXT_color_buffer_float");
  }

  /** Passes averaged so far. */
  get passes(): number {
    return this.done;
  }

  get finished(): boolean {
    return this.done >= PASSES;
  }

  /** Start over for these solids (the faces, and the caps of section cuts). */
  start(solids: THREE.Mesh[]): void {
    this.done = 0;
    this.dropModel();
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    for (const s of solids) {
      const of = (m: THREE.Material) =>
        new THREE.ShaderMaterial({ vertexShader: GBUF_VERT, fragmentShader: GBUF_FRAG, uniforms: { uPersp: this.persp }, defines: s.geometry.getAttribute("normal") ? { SMOOTH_NORMALS: "" } : {}, side: THREE.DoubleSide, clipping: true, clippingPlanes: m.clippingPlanes, blending: THREE.NoBlending });
      const mesh = new THREE.Mesh(s.geometry, Array.isArray(s.material) ? s.material.map(of) : of(s.material));
      s.updateWorldMatrix(true, false);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(s.matrixWorld);
      mesh.frustumCulled = false;
      g.add(mesh);
    }
    this.model = g;
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.gbuf && this.w === size.x && this.h === size.y) return;
    this.w = size.x;
    this.h = size.y;
    this.gbuf?.dispose();
    this.sum?.dispose();
    const plain = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false } as const;
    this.gbuf = new THREE.WebGLRenderTarget(this.w, this.h, { ...plain, type: THREE.FloatType, depthBuffer: true });
    this.sum = new THREE.WebGLRenderTarget(this.w, this.h, { ...plain, type: THREE.HalfFloatType, depthBuffer: false });
  }

  /** One more pass of the picture, as `camera` sees it. */
  pass(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera): void {
    if (!this.model || !this.gbuf || !this.sum || this.finished) return;
    const r = this.renderer;
    const i = this.done;
    const cam = camera.clone();
    const [dx, dy] = shiftOf(i);
    cam.setViewOffset(this.w, this.h, dx, dy, this.w, this.h);
    cam.updateMatrixWorld(true);
    this.persp.value = cam instanceof THREE.PerspectiveCamera;
    const u = this.shade.uniforms;
    u.uG.value = this.gbuf.texture;
    u.uSize.value.set(this.w, this.h);
    u.uProj.value.copy(cam.projectionMatrix);
    u.uRadius.value = i % 2 ? NEAR : FAR;
    u.uTurn.value = (i * 2.399963) % (2 * Math.PI);
    u.uBlend.value = 1 / (i + 1);
    const was = { target: r.getRenderTarget(), clear: r.autoClear, color: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha() };
    r.setRenderTarget(this.gbuf);
    r.setClearColor(0x000000, 0);
    r.autoClear = true;
    r.render(this.model, cam);
    r.setRenderTarget(this.sum);
    r.autoClear = false;
    this.fill(this.shade);
    r.setRenderTarget(was.target);
    r.setClearColor(was.color, was.alpha);
    r.autoClear = was.clear;
    this.done++;
  }

  /** Lay the picture so far over what is on the canvas; it comes in over the first few passes. */
  draw(): void {
    if (!this.sum || !this.done) return;
    const r = this.renderer;
    const was = r.autoClear;
    r.autoClear = false;
    this.lay.uniforms.uShade.value = this.sum.texture;
    this.lay.uniforms.uFade.value = Math.min(1, this.done / 8);
    this.fill(this.lay);
    r.autoClear = was;
  }

  private fill(m: THREE.ShaderMaterial): void {
    this.quad.material = m;
    this.renderer.render(this.quad, this.flat);
  }

  private dropModel(): void {
    // The geometry is the view's own: only the materials made here go.
    for (const c of this.model?.children ?? []) {
      const m = (c as THREE.Mesh).material;
      for (const x of Array.isArray(m) ? m : [m]) x.dispose();
    }
    this.model = null;
  }

  dispose(): void {
    this.dropModel();
    this.gbuf?.dispose();
    this.sum?.dispose();
    this.shade.dispose();
    this.lay.dispose();
    this.quad.geometry.dispose();
  }
}
