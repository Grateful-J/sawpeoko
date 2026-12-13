// The outline of a rounded surface: of its soft edges (lane 15), those where one face turns toward the eye and the other away.
// Which ones depends on the camera, so it is decided on the graphics chip, for lines built once: deciding it in the window and
// building the lines again took 1.6 ms of every frame in a kitchen with round handles, knobs and sinks in it.
import * as THREE from "three";
import type { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";

const RULE = /* glsl */ `
{
  // The same rule as looks.ts profileSegments, in world space (the lines are in it).
  vec3 mid = 0.5 * (instanceStart + instanceEnd);
  vec3 look = projectionMatrix[2][3] == -1.0 ? normalize(mid - cameraPosition) : -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  bool one = dot(aFaceA, aFaceA) > 0.0;
  bool two = dot(aFaceB, aFaceB) > 0.0;
  float a = dot(aFaceA, look);
  float b = dot(aFaceB, look);
  bool turns = (a < -1e-6 && b > 1e-6) || (a > 1e-6 && b < -1e-6);
  if (!(one && two ? turns : one != two)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
}`;

/** Draw only the segments of `lines` that are outlines from where the camera is. `normals`: six a segment, its two faces'. */
export function onlyProfiles(lines: LineSegments2, normals: Float32Array): LineSegments2 {
  const both = new THREE.InstancedInterleavedBuffer(normals, 6, 1);
  lines.geometry.setAttribute("aFaceA", new THREE.InterleavedBufferAttribute(both, 3, 0));
  lines.geometry.setAttribute("aFaceB", new THREE.InterleavedBufferAttribute(both, 3, 3));
  const m = lines.material;
  m.onBeforeCompile = (shader) => {
    const at = shader.vertexShader.lastIndexOf("}");
    shader.vertexShader = `attribute vec3 aFaceA;\nattribute vec3 aFaceB;\n${shader.vertexShader.slice(0, at)}${RULE}`;
  };
  m.customProgramCacheKey = () => "sawhorse-soft-profile";
  return lines;
}
