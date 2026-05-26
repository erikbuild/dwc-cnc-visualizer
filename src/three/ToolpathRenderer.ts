// ABOUTME: Composes the Three.js scene from toolpath mesh, camera, controls, and scene furniture.
// ABOUTME: No Vue dependency — takes an HTMLElement and manages its own render loop.

import * as THREE from 'three';
import { CombinedCamera } from './CombinedCamera';
import { TrackballControls } from './TrackballControls';
import { CoordinateAxes } from './CoordinateAxes';
import { GridPlane } from './GridPlane';
import { CuttingPointer } from './CuttingPointer';
import { ToolpathMesh } from './ToolpathMesh';
import { getBoundingBox } from './helpers';
import {
  DARK_THEME_VALUES,
  LIGHT_THEME_VALUES,
  BACKGROUND_PART,
  GRID_PART,
} from './theme';

export type ViewPreset = 'top' | 'front' | 'right' | 'isometric';

export interface ToolpathData {
  vertices: Float32Array;
  frames: Uint32Array;
  colors: Float32Array;
  isRotaryFile?: boolean;
}

export class ToolpathRenderer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: CombinedCamera;
  private controls: TrackballControls;
  private toolpathMesh: ToolpathMesh | null;
  private pointer: THREE.Mesh;
  private axes: THREE.Object3D;
  private grid: THREE.LineSegments;
  private theme: Map<string, string>;
  private dirty: boolean;
  private animationFrameId: number | null;
  private disposed: boolean;

  constructor(container: HTMLElement, darkMode: boolean = true) {
    this.container = container;
    this.theme = darkMode ? DARK_THEME_VALUES : LIGHT_THEME_VALUES;
    this.toolpathMesh = null;
    this.dirty = true;
    this.animationFrameId = null;
    this.disposed = false;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.get(BACKGROUND_PART));

    this.camera = new CombinedCamera(width, height, 50, 0.1, 10000, 0.1, 10000);
    this.camera.position.set(150, -150, 150);
    this.camera.up.set(0, 0, 1);

    this.controls = new TrackballControls(this.camera, this.renderer.domElement);
    this.controls.rotateSpeed = 3.0;
    this.controls.zoomSpeed = 1.5;
    this.controls.panSpeed = 1.0;
    this.controls.staticMoving = true;
    this.controls.addEventListener('change', () => { this.dirty = true; });

    const gridColor = new THREE.Color(this.theme.get(GRID_PART));
    this.grid = new GridPlane(200, 200, 10, gridColor) as unknown as THREE.LineSegments;
    this.scene.add(this.grid);

    this.axes = new CoordinateAxes(200, 200, 200) as unknown as THREE.Object3D;
    this.scene.add(this.axes);

    this.pointer = new CuttingPointer({ color: 0xffffff, diameter: 2 }) as unknown as THREE.Mesh;
    this.pointer.visible = false;
    this.scene.add(this.pointer);

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambient);

    this.startRenderLoop();
  }

  loadToolpath(data: ToolpathData): void {
    if (this.toolpathMesh) {
      this.scene.remove(this.toolpathMesh.group);
      this.toolpathMesh.unload();
    }

    this.toolpathMesh = new ToolpathMesh(this.theme);
    const group = this.toolpathMesh.render(
      { vertices: data.vertices, frames: data.frames, isRotaryFile: data.isRotaryFile },
      data.colors,
    );
    this.scene.add(group);
    this.dirty = true;
  }

  setFrameIndex(frameIndex: number): void {
    if (!this.toolpathMesh) return;
    this.toolpathMesh.setFrameIndex(frameIndex);
    this.toolpathMesh.greyOutLines(frameIndex);
    this.dirty = true;
  }

  updatePointerPosition(x: number, y: number, z: number): void {
    this.pointer.position.set(x, y, z);
    this.pointer.visible = true;
    this.dirty = true;
  }

  hidePointer(): void {
    this.pointer.visible = false;
    this.dirty = true;
  }

  setHideProcessedLines(hide: boolean): void {
    if (!this.toolpathMesh) return;
    this.toolpathMesh.setHideProcessedLines(hide);
    this.dirty = true;
  }

  resetCamera(): void {
    this.camera.position.set(150, -150, 150);
    this.camera.up.set(0, 0, 1);
    this.controls.reset();
    this.dirty = true;
  }

  setView(preset: ViewPreset): void {
    const dist = 300;
    switch (preset) {
      case 'top':
        this.camera.position.set(0, 0, dist);
        this.camera.up.set(0, 1, 0);
        break;
      case 'front':
        this.camera.position.set(0, -dist, 0);
        this.camera.up.set(0, 0, 1);
        break;
      case 'right':
        this.camera.position.set(dist, 0, 0);
        this.camera.up.set(0, 0, 1);
        break;
      case 'isometric':
        this.camera.position.set(dist * 0.7, -dist * 0.7, dist * 0.7);
        this.camera.up.set(0, 0, 1);
        break;
    }
    this.controls.reset();
    this.dirty = true;
  }

  toPerspective(): void {
    this.camera.toPerspective();
    this.dirty = true;
  }

  toOrthographic(): void {
    this.camera.toOrthographic();
    this.dirty = true;
  }

  zoomToFit(): void {
    if (!this.toolpathMesh) return;
    const bbox = getBoundingBox(this.toolpathMesh.group);
    const center = new THREE.Vector3(
      (bbox.min.x + bbox.max.x) / 2,
      (bbox.min.y + bbox.max.y) / 2,
      (bbox.min.z + bbox.max.z) / 2,
    );
    const size = Math.max(
      bbox.max.x - bbox.min.x,
      bbox.max.y - bbox.min.y,
      bbox.max.z - bbox.min.z,
    );
    const dist = size * 1.5;
    this.camera.position.set(
      center.x + dist * 0.7,
      center.y - dist * 0.7,
      center.z + dist * 0.7,
    );
    this.controls.target = center;
    this.controls.reset();
    this.dirty = true;
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.camera.setSize(width, height);
    this.dirty = true;
  }

  setTheme(darkMode: boolean): void {
    this.theme = darkMode ? DARK_THEME_VALUES : LIGHT_THEME_VALUES;
    this.scene.background = new THREE.Color(this.theme.get(BACKGROUND_PART));
    this.dirty = true;
  }

  getToolpathMesh(): ToolpathMesh | null {
    return this.toolpathMesh;
  }

  dispose(): void {
    this.disposed = true;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    this.controls.dispose();
    this.renderer.dispose();

    if (this.toolpathMesh) {
      this.toolpathMesh.unload();
      this.toolpathMesh = null;
    }

    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }

  private startRenderLoop(): void {
    const animate = () => {
      if (this.disposed) return;
      this.animationFrameId = requestAnimationFrame(animate);
      this.controls.update();
      if (this.dirty) {
        this.renderer.render(this.scene, this.camera);
        this.dirty = false;
      }
    };
    animate();
  }
}

export default ToolpathRenderer;
