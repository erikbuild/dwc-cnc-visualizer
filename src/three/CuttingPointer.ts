// ABOUTME: Sphere mesh marking the current tool head position.
// ABOUTME: Ported from gSender (GPL-3.0, Sienci Labs).

import * as THREE from 'three';

interface CuttingPointerOptions {
  color?: THREE.ColorRepresentation;
  diameter?: number;
  widthSegments?: number;
  heightSegments?: number;
  phiStart?: number;
  phiLength?: number;
  thetaStart?: number;
  thetaLength?: number;
}

class CuttingPointer {
  constructor(options: CuttingPointerOptions) {
    const {
      color = 0xffffff,
      diameter = 1,
      widthSegments = 32,
      heightSegments = 32,
      phiStart = 0,
      phiLength = Math.PI * 2,
      thetaStart = 0,
      thetaLength = Math.PI,
    } = { ...options };
    const radius = Number(diameter / 2) || 1;

    const geometry = new THREE.SphereGeometry(
      radius,
      widthSegments,
      heightSegments,
      phiStart,
      phiLength,
      thetaStart,
      thetaLength,
    );
    const material = new THREE.MeshBasicMaterial({
      color: color,
    });

    return new THREE.Mesh(geometry, material);
  }
}

export { CuttingPointer };
export default CuttingPointer;
