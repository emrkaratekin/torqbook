/**
 * Reads the vehicle models. Each .bin file is a JSON header followed by quantised
 * vertices: 16-bit positions, 8-bit normals and a baked ambient occlusion value.
 * Every mesh in it belongs to one zone, which is what makes the vehicle clickable.
 */
import * as THREE from 'three';
import type { BodyType } from '../core/types';

type Look = THREE.MeshPhysicalMaterialParameters & { seeThrough?: boolean };
const look = (color: string, roughness: number, metalness: number, more: Look = {}): Look => ({ color, roughness, metalness, ...more });
const MATERIALS: Record<string, Look> = {
  paint: look('#a9b2b8', 0.34, 0.5, { clearcoat: 1, clearcoatRoughness: 0.035 }),
  glass: look('#20282b', 0.04, 0, { transparent: true, opacity: 0.52, clearcoat: 1, clearcoatRoughness: 0.02, seeThrough: true }),
  darkGlass: look('#14181a', 0.05, 0, { transparent: true, opacity: 0.6, clearcoat: 1, seeThrough: true }),
  diffuser: look('#dfe4e2', 0.25, 0, { transparent: true, opacity: 0.72 }),
  lens: look('#dfe8ea', 0.03, 0, { transparent: true, opacity: 0.2, clearcoat: 1, clearcoatRoughness: 0.01, seeThrough: true }),
  tailLens: look('#a30d10', 0.06, 0, { transparent: true, opacity: 0.62, clearcoat: 1, clearcoatRoughness: 0.02, seeThrough: true }),
  lamp: look('#ffffff', 0.3, 0, { emissive: '#f4f8ff', emissiveIntensity: 1.1 }),
  redLamp: look('#c81414', 0.35, 0, { emissive: '#ff1a12', emissiveIntensity: 0.55 }),
  signal: look('#d9800f', 0.2, 0, { clearcoat: 1 }),
  redReflector: look('#8e1012', 0.18, 0, { clearcoat: 1 }),
  darkRed: look('#3b0708', 0.4, 0.2),
  seal: look('#0c0d0e', 0.32, 0),
  black: look('#141517', 0.5, 0.05),
  blackPaint: look('#1b1d1f', 0.4, 0.3),
  plastic: look('#2e3135', 0.62, 0),
  rubber: look('#161718', 0.86, 0),
  chrome: look('#e6e8ea', 0.12, 1),
  mirror: look('#cfd6da', 0.02, 1),
  rim: look('#b9bec2', 0.24, 0.92),
  darkRim: look('#34383c', 0.34, 0.75, { clearcoat: 0.6 }),
  aluminium: look('#b3b7ba', 0.42, 0.85),
  cast: look('#6f7478', 0.55, 0.75),
  darkCast: look('#4a4e52', 0.46, 0.7),
  disc: look('#a9adb0', 0.26, 0.95),
  caliper: look('#b32018', 0.38, 0.15, { clearcoat: 0.6 }),
  greyCaliper: look('#70767a', 0.4, 0.75, { clearcoat: 0.5 }),
  frame: look('#3d4349', 0.36, 0.55, { clearcoat: 1, clearcoatRoughness: 0.08 }),
  sheet: look('#8f979c', 0.45, 0.55, { clearcoat: 0.3, clearcoatRoughness: 0.3 }),
  spring: look('#c29a2b', 0.42, 0.2),
  exhaustSteel: look('#8c8178', 0.45, 0.75),
  fabric: look('#5b6066', 0.95, 0),
  leather: look('#1c1d1f', 0.62, 0),
  screen: look('#0a0d10', 0.08, 0, { clearcoat: 1 }),
  plate: look('#eef0f0', 0.45, 0),
  gold: look('#b98a3c', 0.3, 0.9),
  copper: look('#a06a48', 0.4, 0.85),
};

export interface PartData {
  zone: string;
  body: boolean;
  seeThrough: boolean;
  color: string;
  opacity: number;
  glow: string;
  glowStrength: number;
  transparent?: boolean;
}
export type PartMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial> & { userData: PartData };
export interface VehicleModel {
  root: THREE.Group;
  zones: Map<string, PartMesh[]>;
  length: number;
  height: number;
}
interface Header {
  origin: [number, number, number];
  scale: [number, number, number];
  parts: [zone: string, material: string, body: 0 | 1, vertices: number, indices: number, wideIndex: 0 | 1][];
}

const FILES = import.meta.glob<string>('../models/*.bin', { query: '?url', import: 'default', eager: true });
const cache = new Map<BodyType, Promise<ArrayBuffer>>();
function fetchModel(body: BodyType): Promise<ArrayBuffer> {
  let file = cache.get(body);
  if (!file) {
    file = fetch(FILES[`../models/${body}.bin`]).then((r) => {
      if (!r.ok) throw new Error(`Model ${body} is missing`);
      return r.arrayBuffer();
    });
    file.catch(() => cache.delete(body));
    cache.set(body, file);
  }
  return file;
}

export async function loadVehicle(body: BodyType): Promise<VehicleModel> {
  const buffer = await fetchModel(body);
  const headerSize = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerSize))) as Header;
  const root = new THREE.Group();
  const zones = new Map<string, PartMesh[]>();
  let at = 4 + headerSize;

  for (const [zone, materialName, isBody, vertices, indices, wide] of header.parts) {
    const packed = new Uint16Array(buffer, at, vertices * 4);
    at += vertices * 8;
    const shading = new Uint8Array(buffer, at, vertices * 4);
    const normals = new THREE.InterleavedBuffer(new Int8Array(buffer, at, vertices * 4), 4);
    at += vertices * 4;
    const position = new Float32Array(vertices * 3);
    const color = new Uint8Array(vertices * 3);
    for (let i = 0; i < vertices; i++) {
      for (let k = 0; k < 3; k++) position[i * 3 + k] = packed[i * 4 + k] * header.scale[k] + header.origin[k];
      // The baked occlusion darkens gaps and corners.
      color.fill(255 * (0.1 + 0.9 * (shading[i * 4 + 3] / 255) ** 1.25), i * 3, i * 3 + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(normals, 3, 0, true));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
    geometry.setIndex(new THREE.BufferAttribute(wide ? new Uint32Array(buffer, at, indices) : new Uint16Array(buffer, at, indices), 1));
    at += Math.ceil((indices * (wide ? 4 : 2)) / 4) * 4;

    const { seeThrough = false, ...params } = MATERIALS[materialName] ?? MATERIALS.plastic;
    const material = new THREE.MeshPhysicalMaterial({ ...params, vertexColors: true, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geometry, material) as unknown as PartMesh;
    mesh.userData = {
      zone,
      body: Boolean(isBody),
      seeThrough,
      color: String(params.color),
      opacity: params.opacity ?? 1,
      glow: String(params.emissive ?? '#000000'),
      glowStrength: params.emissiveIntensity ?? 0,
    };
    root.add(mesh);
    const list = zones.get(zone);
    if (list) list.push(mesh);
    else zones.set(zone, [mesh]);
  }
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  root.position.x = -box.getCenter(new THREE.Vector3()).x;
  return { root, zones, length: size.x, height: size.y };
}
export function disposeVehicle(model: VehicleModel) {
  for (const meshes of model.zones.values())
    for (const m of meshes) {
      m.geometry.dispose();
      m.material.dispose();
    }
}
