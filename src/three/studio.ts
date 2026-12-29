/** A photo studio around the vehicle: long soft boxes leave the light streaks real paint shows. */
import * as THREE from 'three';

type Vec = [number, number, number];
const SOFT_BOXES: [position: Vec, size: Vec, color: string, strength: number][] = [
  [[0, -1.05, 0], [30, 0.1, 30], '#94999a', 0.55],
  [[0, 11, 3.6], [15, 0.2, 2], '#ffffff', 9],
  [[0, 11, -3.6], [15, 0.2, 2], '#ffffff', 9],
  [[0, 12, 0], [9, 0.2, 1.6], '#ffffff', 5],
  [[2, 4.6, 13], [17, 2.4, 0.2], '#ffffff', 4.2],
  [[-2, 4.6, -13], [17, 2.4, 0.2], '#ffffff', 3],
  [[13, 5, 0], [0.2, 3, 11], '#fff6ea', 3.6],
  [[-13, 5, 0], [0.2, 3, 11], '#eaf2ff', 3],
  [[0, 0.6, 14], [30, 1.6, 0.1], '#2b2d2f', 0.6],
  [[0, 0.6, -14], [30, 1.6, 0.1], '#2b2d2f', 0.6],
];

export function studioLight(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const materials: THREE.Material[] = [];
  const add = (position: Vec, size: Vec, color: string, strength: number, side: THREE.Side = THREE.FrontSide) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side });
    const mesh = new THREE.Mesh(cube, material);
    mesh.position.set(...position);
    mesh.scale.set(...size);
    scene.add(mesh);
    materials.push(material);
  };
  add([0, 7, 0], [30, 16, 30], '#aab1b3', 0.42, THREE.BackSide);
  for (const box of SOFT_BOXES) add(...box);
  const generator = new THREE.PMREMGenerator(renderer);
  const light = generator.fromScene(scene, 0.012, 0.1, 60);
  generator.dispose();
  cube.dispose();
  for (const m of materials) m.dispose();
  return light;
}
