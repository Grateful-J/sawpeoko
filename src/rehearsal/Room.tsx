import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { SceneData } from "../kernel/types";
import type { Step } from "./review";

// Partition the kernel triangles once by their closest scheduled ancestor.
// Keep the room translucent so the near wall cannot hide the build.
export function schedule(scene: SceneData, steps: Step[]) {
  const {
    mesh,
    state: { graph },
  } = scene;
  const at = new Map(steps.flatMap((s, i) => s.ids.map((id) => [id, i] as const)));
  const parents = new Map(graph.nodes.map((n) => [n.id, n.parent]));
  const owners = new Map(graph.objects.map((n) => [n.id, n.parent]));
  const meshes = new Map(graph.meshes.map((n) => [n.id, n.parent]));
  const counter = steps.findIndex((s) => s.group === "Counters");
  const groups = steps.map(() => [] as number[]);
  const time = mesh.parts.map((p) => {
    if (/countertop|worktop/i.test(p.material ?? "")) return counter;
    let id = (p.kind === "mesh" ? meshes : owners).get(p.owner);
    for (let i = 0; id != null && i <= parents.size; i++) {
      if (at.has(id)) return at.get(id)!;
      id = parents.get(id);
    }
    return steps.length - 1;
  });
  for (let t = 0; t < mesh.faceIds.length; t++) {
    const i = t * 3;
    groups[time[mesh.faceIds[t]]].push(mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]);
  }
  return groups;
}

function stage(canvas: HTMLCanvasElement, scene: SceneData, steps: Step[]) {
  const groups = schedule(scene, steps);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const world = new T.Scene();
  world.background = new T.Color("#e6edeb");
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 1000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  const position = new T.BufferAttribute(scene.mesh.positions, 3);
  const geometry = new T.BufferGeometry().setAttribute("position", position);
  geometry.setIndex(new T.BufferAttribute(scene.mesh.indices, 1));
  geometry.computeVertexNormals();
  const light = new T.DirectionalLight(0xfffaf2, 2.1);
  light.position.set(4, -6, 9);
  world.add(light, new T.HemisphereLight(0xffffff, 0xb3c7da, 1.7));
  const solid = (color: string) => new T.MeshLambertMaterial({ color, side: T.DoubleSide });
  const wood = solid("#d4b892"),
    current = solid("#148981"),
    wall = solid("#718994"),
    stone = solid("#577385");
  wall.transparent = true;
  wall.opacity = 0.22;
  wall.depthWrite = false;
  const objects = groups.map((indices) => {
    const g = new T.BufferGeometry().setAttribute("position", position).setAttribute("normal", geometry.getAttribute("normal"));
    g.setIndex(indices);
    // A shared position array spans the job. Compute bounds only over this step.
    const box = new T.Box3(),
      v = new T.Vector3();
    for (const i of indices) box.expandByPoint(v.fromBufferAttribute(position, i));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const obj = new T.Mesh(g, wood);
    world.add(obj);
    return obj;
  });
  const dots = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({ color: "#ff5314", size: 6, sizeAttenuation: false, depthTest: false, transparent: true }),
  );
  dots.renderOrder = 10;
  world.add(dots);
  const all = new T.Box3().setFromBufferAttribute(position);
  let radius = 1;
  const draw = () => renderer.render(world, camera);
  function resize() {
    const w = canvas.clientWidth || 1,
      h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.top = radius * Math.max(1, h / w);
    camera.bottom = -camera.top;
    camera.right = radius * Math.max(1, w / h);
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    draw();
  }
  function fit(box: T.Box3) {
    if (box.isEmpty()) return;
    radius = Math.max(0.1, box.getSize(new T.Vector3()).length() * 0.56);
    box.getCenter(controls.target);
    camera.position
      .set(1, -1.6, 1.3)
      .normalize()
      .multiplyScalar(3 * radius)
      .add(controls.target);
    camera.zoom = 1;
    controls.update();
    resize();
  }
  let focused: string | undefined;
  function show(i: number, alone: boolean) {
    const s = steps[i];
    const box = new T.Box3();
    objects.forEach((obj, k) => {
      const inScope = s.cabinetId != null ? steps[k].cabinetId === s.cabinetId : k === i;
      obj.visible = k <= i && (!alone || inScope);
      if (inScope) box.union(obj.geometry.boundingBox!);
      obj.material = k === 0 ? wall : k === i ? current : steps[k].group === "Counters" ? stone : wood;
    });
    dots.geometry.dispose();
    dots.geometry = new T.BufferGeometry().setFromPoints((s.holes ?? []).map((p) => new T.Vector3(...p)));
    // Leave a close inspection at the chosen angle while stepping through the same cabinet.
    const scope = alone ? (s.cabinetId == null ? "step" + i : "cabinet" + s.cabinetId) : undefined;
    if (scope && scope !== focused) fit(box);
    focused = scope;
    draw();
  }
  fit(all);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", draw);
  return {
    show,
    reset: () => fit(all),
    dispose() {
      observer.disconnect();
      controls.dispose();
      objects.forEach((o) => o.geometry.dispose());
      geometry.dispose();
      dots.geometry.dispose();
      for (const mat of [wall, wood, stone, current, dots.material]) mat.dispose();
      renderer.dispose();
    },
  };
}

export function Room({ scene, steps, index }: { scene: SceneData; steps: Step[]; index: number }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    view = useRef<ReturnType<typeof stage> | null>(null);
  const [alone, isolate] = useState(false),
    [failed, fail] = useState(false);
  useEffect(() => {
    try {
      view.current = stage(canvas.current!, scene, steps);
    } catch {
      fail(true);
    }
    return () => {
      view.current?.dispose();
      view.current = null;
    };
  }, [scene, steps]);
  useEffect(() => view.current?.show(index, alone), [index, alone, scene, steps]);
  if (failed) return <p role="alert">3D unavailable. Enable WebGL and reopen this check.</p>;
  return (
    <div>
      <canvas ref={canvas} aria-label="Room assembly" />
      <div className="line">
        <button
          className="btn"
          aria-pressed={alone}
          onClick={() => {
            isolate(!alone);
            if (alone) view.current?.reset();
          }}
        >
          Isolate
        </button>
        <button
          className="btn"
          onClick={() => {
            isolate(false);
            view.current?.reset();
          }}
        >
          Whole room
        </button>
        Drag to orbit · Scroll to zoom
      </div>
    </div>
  );
}
