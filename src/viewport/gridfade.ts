// The ground grid fades out where its lines crowd together. Far off, or seen at a low angle, a
// grid packs many lines into each pixel and shimmers: each level goes before its lines touch.
import type * as THREE from "three";

/** What the fade needs of the camera, set once a frame: the eye; and the size of a CSS pixel
 * (metres for each metre of distance, or metres in a parallel view) with how steeply a parallel
 * view looks down (-1: a perspective view). */
export interface GridView {
  uGridEye: { value: THREE.Vector3 };
  uGridPx: { value: THREE.Vector2 };
}

/** Lines this close (CSS px) are gone, and this far apart they are whole. */
export const FADE_PX: readonly [number, number] = [2.5, 8];

/** How strongly a level of `spacing` metres is drawn at `p` (z = 0 ground): the shader's rule, in plain numbers. */
export function gridFade(spacing: number, eye: readonly number[], p: readonly number[], scale: number, steep: number): number {
  // A parallel view straight along the ground sees the whole grid as one line: it stays.
  if (steep >= 0 && steep < 0.02) return 1;
  const d = Math.hypot(eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]);
  const foot = steep >= 0 ? scale / steep : (scale * d * d) / Math.max(Math.abs(eye[2] - p[2]), 1e-4);
  const t = Math.min(1, Math.max(0, (spacing / foot - FADE_PX[0]) / (FADE_PX[1] - FADE_PX[0])));
  return t * t * (3 - 2 * t);
}

export function fadeFarGrid(m: THREE.LineBasicMaterial, spacing: number, view: GridView): THREE.LineBasicMaterial {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, view, { uGridSpacing: { value: spacing } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGround;").replace("#include <project_vertex>", "#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGround;\nuniform vec3 uGridEye;\nuniform vec2 uGridPx;\nuniform float uGridSpacing;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
if (uGridPx.y < 0.0 || uGridPx.y >= 0.02) {
  vec3 to = uGridEye - vGround;
  float foot = uGridPx.y >= 0.0 ? uGridPx.x / uGridPx.y : uGridPx.x * dot(to, to) / max(abs(to.z), 1e-4);
  diffuseColor.a *= smoothstep(${FADE_PX[0].toFixed(1)}, ${FADE_PX[1].toFixed(1)}, uGridSpacing / foot);
}`,
      );
  };
  m.customProgramCacheKey = () => "sawhorse-grid-fade";
  return m;
}
