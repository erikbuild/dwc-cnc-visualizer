// ABOUTME: Work surface grid plane for the toolpath scene.
// ABOUTME: Ported from gSender's GridLine.js (GPL-3.0, Sienci Labs).

import * as THREE from 'three';

class GridPlane {
  group = new THREE.Object3D();

  colorGrid = new THREE.Color(0x888888);

  constructor(sizeX: number, sizeY: number, step: number, colorGrid: THREE.ColorRepresentation) {
    colorGrid = new THREE.Color(colorGrid) || this.colorGrid;
    const vertices: number[] = [];
    const halfSizeX = sizeX / 2;
    const halfSizeY = sizeY / 2;

    // Add lines parallel to the Y-axis (vertical lines)
    const stepX = sizeX / step;
    for (let i = 0; i <= stepX; i++) {
      const x = -halfSizeX + i * step;
      vertices.push(x, -halfSizeY, 0, x, halfSizeY, 0);
    }

    // Add lines parallel to the X-axis (horizontal lines)
    const stepY = sizeY / step;
    for (let i = 0; i <= stepY; i++) {
      const y = -halfSizeY + i * step;
      vertices.push(-halfSizeX, y, 0, halfSizeX, y, 0);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(vertices), 3),
    );

    const material = new THREE.LineBasicMaterial({ color: colorGrid });
    const grid = new THREE.LineSegments(geometry, material);

    // grid.rotation.x = Math.PI / 2;
    grid.material.opacity = 0.15;
    grid.material.transparent = true;
    grid.material.depthWrite = false;

    this.group.add(grid);
  }
}

export { GridPlane };
export default GridPlane;
