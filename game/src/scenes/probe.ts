import { BoxGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three';
import type { App } from '../platform/renderer';
import { Loop } from '../engine/loop';
import { Rng } from '../engine/rng';

/**
 * M0 probe: a ground plane, a few boxes and one light, to prove the renderer, the loop and the asset
 * pipeline run in this repository. Nothing here is game content.
 */
export async function run(app: App): Promise<void> {
  const scene = new Scene();
  scene.background = new Color(0x0b1118);

  const camera = new PerspectiveCamera(55, 1, 0.1, 4000);
  camera.position.set(16, 9, 20);
  camera.lookAt(0, 1, 0);

  const sun = new DirectionalLight(0xffe2c4, 3);
  sun.position.set(30, 40, 10);
  scene.add(sun);
  scene.add(new HemisphereLight(0x9fb6cc, 0x1b2733, 0.7));

  const ground = new Mesh(new PlaneGeometry(400, 400), new MeshStandardMaterial({ color: 0x8fa0ae, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const rng = new Rng(20261207);
  const paint = new MeshStandardMaterial({ color: 0xb9b7ae, roughness: 0.6, metalness: 0.2 });
  const amber = new MeshStandardMaterial({ color: 0xe3b21c, roughness: 0.5, metalness: 0.1 });
  const boxes: Mesh[] = [];
  for (let i = 0; i < 24; i++) {
    const w = rng.range(1, 4);
    const h = rng.range(1, 6);
    const d = rng.range(1, 4);
    const box = new Mesh(new BoxGeometry(w, h, d), i % 6 === 0 ? amber : paint);
    box.position.set(rng.range(-20, 20), h / 2, rng.range(-20, 20));
    scene.add(box);
    boxes.push(box);
  }

  app.onResize((w, h) => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });

  let angle = 0;
  const loop = new Loop({
    step() {
      /* Nothing to simulate yet. */
    },
    render(_alpha, frameSeconds) {
      angle += frameSeconds * 0.05;
      camera.position.set(Math.sin(angle) * 24, 9, Math.cos(angle) * 24);
      camera.lookAt(0, 1, 0);
      app.renderer.render(scene, camera);
    },
  });
  app.setFrame((t) => loop.frame(t));
  window.__sf.loop = loop;
  window.__sf.boxes = boxes.length;
}
