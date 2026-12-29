import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { prism } from "../../plugins/room-layout/room.js";
import type { Frame } from "../../plugins/cabinet-generator/row.js";
import { baseLabel, type Placed, type lowWalls } from "./ladderLayout";

export type Display = {
  scope: Placed[];
  count: number;
  picked: Placed[];
  active?: Placed;
  walls: boolean;
  labels: boolean;
};

function rotation({ linear: [x, y, z] }: Frame) {
  return new T.Matrix4().set(x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, 0, 0, 0, 1);
}

export function ladderScene(canvas: HTMLCanvasElement, parts: Placed[], walls: ReturnType<typeof lowWalls>, pick: (p: Placed, whole?: boolean) => void) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 1000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.maxPolarAngle = Math.PI * 0.49;
  const light = new T.DirectionalLight(0xfff5de, 2.2);
  light.position.set(-3, -4, 8);
  scene.add(light, new T.HemisphereLight(0xffffff, 0xc2d4e3, 1.65));
  const solid = (color: string) => new T.MeshLambertMaterial({ color });
  const rail = solid("#73b4ae"), sleeper = solid("#e9b36e"), selected = solid("#078c93"), active = solid("#ff842c");
  const fault = solid("#de263f"), edge = new T.LineBasicMaterial({ color: "#284346" });
  const plaster = new T.MeshBasicMaterial({ color: "#829ca8", transparent: true, opacity: 0.24, depthWrite: false });
  const outline = new T.LineBasicMaterial({ color: "#69818d", transparent: true, opacity: 0.45, depthWrite: false });
  function add(geometry: T.BufferGeometry, material: T.Material, line: T.LineBasicMaterial) {
    const mesh = new T.Mesh(geometry, material);
    mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry), line));
    scene.add(mesh);
    return mesh;
  }
  const room = walls.map(({ poly, z0, z1, transform }) => {
    // Both wall generators return four-sided footprints, including mitres.
    const { positions, faces } = prism(poly, z0, z1);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions.flat(), 3));
    geometry.setIndex(faces.flatMap(([[a,b,c,d]]) => [a,b,c, a,c,d]));
    geometry.applyMatrix4(rotation(transform)).translate(...transform.translation);
    return add(geometry, plaster, outline);
  });
  const boards = parts.map(part => {
    const { member: m, ladder } = part;
    const mesh = add(new T.BoxGeometry(m.w, m.d, m.height), rail, edge);
    mesh.setRotationFromMatrix(rotation(ladder.world));
    mesh.position.set(...part.center);
    const label = document.createElement("span");
    canvas.parentElement!.append(label);
    // For a crowded overview, try either end of the same rail before hiding its label.
    const anchors = part.sleeper ? [mesh.position] : [mesh.position, ...[-0.36, 0.36].map(t =>
      new T.Vector3(m.w * t, 0, 0).applyQuaternion(mesh.quaternion).add(mesh.position))];
    return { mesh, label, part, anchors, title: baseLabel(ladder) };
  });
  let display: Display | undefined;
  let width = 1, height = 1, spanX = 1, spanY = 1;
  const v = new T.Vector3();
  // Project labels only on a redraw. Leave the active tag unobscured, then
  // keep only non-overlapping labels. Every tag remains in the parts list.
  function draw() {
    renderer.render(scene, camera);
    const named = new Set();
    const taken: { x: number; y: number; w: number }[] = [];
    for (const { anchors, label, part } of labels) {
      const frameLabel = label.dataset.frame === "true";
      if (frameLabel && named.has(part.ladder)) {
        label.hidden = true;
        continue;
      }
      const w = Math.min(82, label.textContent!.length * 3.9 + 8);
      label.hidden = true;
      for (let i = 0; i < (frameLabel ? anchors.length : 1); i++) {
        v.copy(anchors[i]).project(camera);
        const x = (v.x + 1) * width / 2, y = (1 - v.y) * height / 2;
        if (x < w || y < 12 || x > width - w || y > height - 12 ||
          taken.some(r => Math.abs(x - r.x) < r.w + w && Math.abs(y - r.y) < 24)) continue;
        label.hidden = false;
        label.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
        named.add(part.ladder);
        taken.push({ x, y, w });
        break;
      }
    }
  }
  let labels: typeof boards = [];
  function resize() {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    const scale = Math.max(spanX / width, spanY / height) * 0.59;
    camera.right = scale * width;
    camera.left = -camera.right;
    camera.top = scale * height;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    draw();
  }
  let overhead = false;
  function fit(plan = false) {
    finishMotion?.();
    overhead = plan;
    if (!display?.scope.length) return;
    const { scope } = display;
    const boxes = boards.filter(b => scope.includes(b.part)).map(b => b.mesh);
    if (display.walls) boxes.push(...room);
    const bounds = new T.Box3();
    for (const mesh of boxes) bounds.expandByObject(mesh);
    bounds.getCenter(controls.target);
    const one = scope.every(p => p.ladder === scope[0].ladder);
    const eye = plan ? new T.Vector3(0, -0.00001, 1) : one ? new T.Vector3(0.44, -1, 0.94) : new T.Vector3(1, -0.18, 1.28);
    if (one && !display.walls) eye.applyMatrix4(rotation(scope[0].ladder.world));
    camera.position.copy(eye.normalize().multiplyScalar(bounds.getSize(v).length() * 2)).add(controls.target);
    camera.zoom = 1;
    controls.update();
    camera.updateMatrixWorld();
    // Fit in camera axes, including turned runs and tall portrait screens.
    const projected = new T.Box3();
    for (const mesh of boxes) {
      const pos = mesh.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        projected.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
      }
    }
    spanX = 2 * Math.max(-projected.min.x, projected.max.x);
    spanY = 2 * Math.max(-projected.min.y, projected.max.y);
    resize();
  }
  // A short lift illustrates a single step. Finish or cancel before a new
  // action, never move a cut or run a continuous render loop.
  let finishMotion: (() => void) | undefined;
  function lift(part: Placed, adding: boolean) {
    const board = boards.find(b => b.part === part)!;
    const { mesh } = board;
    const start = performance.now();
    let request = 0;
    finishMotion = () => {
      cancelAnimationFrame(request);
      mesh.position.set(...part.center);
      mesh.visible = adding;
      finishMotion = undefined;
    };
    function move(time: number) {
      const t = Math.min(1, Math.max(0, (time - start) / 220));
      mesh.visible = true;
      mesh.position.z = part.center[2] + part.member.height * (adding ? 1 - t : t) ** 2;
      if (t < 1) request = requestAnimationFrame(move);
      else finishMotion?.();
      draw();
    }
    move(start);
  }
  function show(next: Display) {
    finishMotion?.();
    const prior = display?.count ?? next.count;
    const refit = display?.scope !== next.scope || display.walls !== next.walls;
    display = next;
    for (const wall of room) wall.visible = next.walls;
    const visible = new Set(next.scope.slice(0, next.count));
    const overview = next.scope === parts && new Set(next.scope.map(p => p.ladder)).size > 1;

    labels = [];
    for (const b of boards) {
      const { mesh, label, part } = b;
      const focus = next.active === part, chosen = next.picked.includes(part);
      mesh.visible = visible.has(part);
      mesh.material = part.problems.length ? fault : focus ? active : chosen ? selected : part.sleeper ? sleeper : rail;
      label.hidden = true;
      if (!mesh.visible || !next.labels) continue;
      const showTag = !overview || focus || chosen || !!part.problems.length;
      label.dataset.frame = String(!showTag);
      label.textContent = showTag ? "#" + part.member.tag : b.title;
      label.className = "ladder-label" + (part.problems.length ? " bad" : focus ? " current" : "");
      if (focus || chosen || part.problems.length) labels.unshift(b);
      else labels.push(b);
    }
    // Try the long rails before narrower sleepers when labels compete for space.
    if (overview) labels.sort((a, b) => Number(a.label.dataset.frame === "true") * (a.part.sleeper ? 2 : 1)
      - Number(b.label.dataset.frame === "true") * (b.part.sleeper ? 2 : 1));
    if (refit) fit(overhead);
    else if (Math.abs(prior - next.count) === 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      lift(next.scope[Math.min(prior, next.count)], next.count > prior);
    else draw();
  }
  const ray = new T.Raycaster();
  let start: T.Vector2 | undefined;
  function down(e: PointerEvent) {
    start = e.isPrimary && !e.button ? new T.Vector2(e.clientX, e.clientY) : undefined;
  }
  function up(e: PointerEvent) {
    if (finishMotion || !start || start.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4) return;
    // A tag can sit above another member in an oblique view. Pick the
    // printed tag first, then raycast bare wood behind the overlay.
    for (const { label, part } of labels) {
      if (label.hidden) continue;
      const r = label.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return pick(part, label.dataset.frame === "true");
    }
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2 * (e.clientX - box.left) / width - 1, 1 - 2 * (e.clientY - box.top) / height), camera);
    const hit = ray.intersectObjects(boards.filter(b => b.mesh.visible).map(b => b.mesh), false)[0];
    const board = hit && boards.find(b => b.mesh === hit.object);
    if (board) pick(board.part);
  }
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointerup", up);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", draw);
  return { show, fit, dispose() {
    finishMotion?.();
    observer.disconnect();
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointerup", up);
    controls.dispose();
    for (const b of boards) b.label.remove();
    scene.traverse(o => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments) o.geometry.dispose();
    });
    for (const m of [rail, sleeper, selected, active, fault, edge, plaster, outline]) m.dispose();
    renderer.dispose();
  }};
}
