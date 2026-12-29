import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Layer } from '../core/zones';
import type { BodyType } from '../core/types';
import { useApp } from '../app';
import { disposeVehicle, loadVehicle } from './model';
import type { PartMesh, VehicleModel } from './model';
import { studioLight } from './studio';

const HIGHLIGHT = new THREE.Color('#ff5a1f');

interface World {
  scene: THREE.Scene;
  model: VehicleModel | null;
  frame: (reset?: boolean) => void;
  repaint: (shadows?: boolean) => void;
}
export interface StageProps {
  body: BodyType;
  layer: Layer;
  selected?: string | null;
  /** Zone id -> colour. Zones that are not listed keep their own material. */
  colors: Record<string, string>;
  onSelect?: (zone: string) => void;
  /** Turns slowly until someone touches it. */
  spin?: boolean;
}

export default function Stage({ body, layer, selected = null, colors, onSelect, spin = false }: StageProps) {
  const { t, zone: zoneName } = useApp();
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null);
  const latest = useRef({ layer, onSelect });
  latest.current = { layer, onSelect };
  const [tip, setTip] = useState<{ zone: string; x: number; y: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    const canvas = renderer.domElement;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    el.append(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    const environment = studioLight(renderer);
    scene.environment = environment.texture;
    const key = new THREE.DirectionalLight('#ffffff', 0.9);
    key.position.set(1.2, 7, 2.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
    Object.assign(key.shadow, { radius: 6, bias: -0.0008, normalBias: 0.03 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.4 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(key, floor);

    const controls = new OrbitControls(camera, canvas);
    Object.assign(controls, { enableDamping: true, enablePan: false, maxPolarAngle: 1.52, minPolarAngle: 0.15, autoRotateSpeed: 0.9 });
    controls.autoRotate = spin && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.addEventListener('start', () => (controls.autoRotate = false));

    // Draws only when something moved, so an open page costs no battery.
    let pending = 3;
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (controls.update() || pending > 0) {
        renderer.render(scene, camera);
        pending--;
      }
    };
    const w: World = {
      scene,
      model: null,
      repaint(shadows) {
        if (shadows) renderer.shadowMap.needsUpdate = true;
        pending = 3;
      },
      frame(reset) {
        if (!w.model) return;
        const halfY = (camera.fov * Math.PI) / 360;
        const halfX = Math.atan(Math.tan(halfY) * camera.aspect);
        const { length, height } = w.model;
        const distance = Math.max((length * 0.5) / Math.tan(halfX), (height * 0.72) / Math.tan(halfY)) + length * 0.12;
        const direction = reset
          ? new THREE.Vector3(0.62, 0.36, 0.78).normalize()
          : camera.position.clone().sub(controls.target).normalize();
        controls.target.set(0, height * 0.47, 0);
        camera.position.copy(controls.target).addScaledVector(direction, distance);
        controls.minDistance = distance * 0.35;
        controls.maxDistance = distance * 1.5;
        controls.update();
      },
    };
    world.current = w;
    const resize = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = el;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      w.frame();
      w.repaint();
    });
    resize.observe(el);
    loop();

    const ray = new THREE.Raycaster();
    const zoneAt = (e: PointerEvent): string | undefined => {
      const b = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
      const wantBody = latest.current.layer === 'body';
      const hit = ray.intersectObjects(w.model?.root.children ?? []).find((h) => (h.object as PartMesh).userData.body === wantBody);
      return (hit?.object as PartMesh | undefined)?.userData.zone;
    };
    let down: [number, number] | null = null;
    let lastMove = 0;
    const events = new AbortController();
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
      canvas.addEventListener(type, fn, { signal: events.signal });
    on('pointerdown', (e) => {
      down = [e.clientX, e.clientY];
      setTip(null);
    });
    on('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) {
        const id = zoneAt(e);
        if (id) latest.current.onSelect?.(id);
      }
      down = null;
    });
    on('pointermove', (e) => {
      if (!latest.current.onSelect || e.pointerType === 'touch' || e.buttons || e.timeStamp - lastMove < 45) return;
      lastMove = e.timeStamp;
      const id = zoneAt(e);
      const b = el.getBoundingClientRect();
      canvas.style.cursor = id ? 'pointer' : 'grab';
      setTip(id ? { zone: id, x: Math.min(e.clientX - b.left, b.width - 170), y: e.clientY - b.top } : null);
    });
    on('pointerleave', () => setTip(null));

    return () => {
      cancelAnimationFrame(raf);
      events.abort();
      resize.disconnect();
      controls.dispose();
      if (w.model) disposeVehicle(w.model);
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      world.current = null;
    };
  }, [spin]);

  useEffect(() => {
    const w = world.current;
    if (!w) return;
    let stale = false;
    loadVehicle(body).then(
      (model) => {
        if (stale || world.current !== w) return disposeVehicle(model);
        if (w.model) {
          w.scene.remove(w.model.root);
          disposeVehicle(w.model);
        }
        w.model = model;
        w.scene.add(model.root);
        w.frame(true);
        setVersion((v) => v + 1);
      },
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [body, spin]);

  useEffect(() => {
    const w = world.current;
    if (!w?.model) return;
    const ghost = layer === 'mechanical';
    for (const [id, meshes] of w.model.zones)
      for (const mesh of meshes) {
        const { material: m, userData: d } = mesh;
        const color = colors[id];
        const picked = id === selected;
        m.color.set(color ?? d.color);
        if (picked) m.emissive.copy(HIGHLIGHT);
        else m.emissive.set(d.glow);
        m.emissiveIntensity = picked ? 0.55 : d.glowStrength;
        const faded = d.body && ghost;
        m.opacity = faded
          ? picked
            ? 0.42
            : color
              ? 0.26
              : 0.05
          : d.seeThrough && (picked || color)
            ? Math.max(d.opacity, 0.75)
            : d.opacity;
        m.transparent = faded || d.opacity < 1;
        if (d.transparent !== m.transparent) {
          d.transparent = m.transparent;
          m.needsUpdate = true;
        }
        m.depthWrite = !m.transparent;
        m.side = faded ? THREE.FrontSide : THREE.DoubleSide;
        mesh.castShadow = !faded && !d.seeThrough;
        mesh.renderOrder = m.transparent ? 2 : 0;
      }
    w.repaint(true);
  }, [version, layer, selected, colors]);

  if (failed) return <div className="stage-note">{t('stage.failed')}</div>;
  return (
    <div className="stage" ref={host} data-ready={version > 0 || undefined}>
      {!version && <span className="stage-note">{t('stage.loading')}</span>}
      {tip && (
        <span className="stage-tip" style={{ left: tip.x + 14, top: tip.y - 12 }}>
          {zoneName(tip.zone)}
        </span>
      )}
    </div>
  );
}
