/**
 * Homepage hero field. Three.js is loaded only when WebGL is available.
 * The scene is decorative: it sits behind the copy and stops for reduced motion.
 */
const FIELD_URL = "https://cdn.jsdelivr.net/npm/three@0.185.1/build/three.module.js";

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function palette() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  return dark
    ? { node: 0xa5b4fc, hub: 0xe0e7ff, line: 0xc7d2fe, lineOpacity: 0.62, emissive: 0x312e81 }
    : { node: 0x4338ca, hub: 0x1e1b4b, line: 0x4f46e5, lineOpacity: 0.45, emissive: 0xc7d2fe };
}

export async function mountHeroField(canvas) {
  const probe = document.createElement("canvas");
  const gl = probe.getContext("webgl") || probe.getContext("experimental-webgl");
  if (!gl) return () => {};
  const connection = navigator.connection;
  if (connection && connection.saveData) return () => {};

  let THREE;
  try {
    THREE = await import(FIELD_URL);
  } catch {
    return () => {};
  }

  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  let noMotion = mq.matches;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
  camera.position.set(-0.6, 0, 6.2);
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(4, 6, 8);
  scene.add(key);

  const group = new THREE.Group();
  scene.add(group);
  const rand = mulberry32(0x71ef);
  const points = [];
  const nodeGeo = new THREE.IcosahedronGeometry(0.16, 0);
  const hubGeo = new THREE.IcosahedronGeometry(0.34, 0);
  const colors = palette();
  const nodeMat = new THREE.MeshStandardMaterial({
    color: colors.node,
    roughness: 0.45,
    metalness: 0.08,
    emissive: colors.emissive,
    emissiveIntensity: 0.25,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: colors.hub,
    roughness: 0.3,
    metalness: 0.1,
    emissive: colors.emissive,
    emissiveIntensity: 0.4,
  });
  for (let i = 0; i < 22; i += 1) {
    const point = new THREE.Vector3((rand() - 0.5) * 9, (rand() - 0.5) * 5.4, (rand() - 0.5) * 2.2);
    points.push(point);
    const mesh = new THREE.Mesh(i === 0 ? hubGeo : nodeGeo, i === 0 ? hubMat : nodeMat);
    mesh.position.copy(point);
    group.add(mesh);
  }
  const linePositions = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      if (points[i].distanceTo(points[j]) < 2.45) {
        linePositions.push(points[i].x, points[i].y, points[i].z, points[j].x, points[j].y, points[j].z);
      }
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: colors.line,
    transparent: true,
    opacity: colors.lineOpacity,
  });
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  const applyTheme = () => {
    const next = palette();
    nodeMat.color.setHex(next.node);
    hubMat.color.setHex(next.hub);
    lineMat.color.setHex(next.line);
    lineMat.opacity = next.lineOpacity;
  };
  const themeObserver = new MutationObserver(applyTheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  const host = canvas.parentElement || canvas;
  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width < 2 || height < 2) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);

  let visible = true;
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  intersection.observe(host);

  let frame = 0;
  let last = performance.now();
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!noMotion && visible && document.visibilityState === "visible") {
      group.rotation.y += dt * 0.1;
      group.rotation.x = Math.sin(now / 4600) * 0.04;
    }
    renderer.render(scene, camera);
  };
  const sync = () => {
    if (noMotion) {
      cancelAnimationFrame(frame);
      frame = 0;
      renderer.render(scene, camera);
      return;
    }
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const onMotion = (event) => {
    noMotion = event.matches;
    sync();
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    sync();
  };
  mq.addEventListener("change", onMotion);
  document.addEventListener("visibilitychange", onVisibility);
  sync();

  return () => {
    cancelAnimationFrame(frame);
    mq.removeEventListener("change", onMotion);
    document.removeEventListener("visibilitychange", onVisibility);
    themeObserver.disconnect();
    resizeObserver.disconnect();
    intersection.disconnect();
    nodeGeo.dispose();
    hubGeo.dispose();
    nodeMat.dispose();
    hubMat.dispose();
    lineGeo.dispose();
    lineMat.dispose();
    renderer.dispose();
  };
}

const canvas = document.querySelector(".hero-field");
if (canvas instanceof HTMLCanvasElement) {
  mountHeroField(canvas);
}
