import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { DT } from './loop';

export type Collider = RAPIER.Collider;
export type RigidBody = RAPIER.RigidBody;

let initPromise: Promise<void> | null = null;

/** Rapier ships its WebAssembly inline; this must resolve before any Physics is constructed. */
export function initPhysics(): Promise<void> {
  initPromise ??= RAPIER.init();
  return initPromise;
}

export interface SurfaceHit {
  toi: number;
  point: Vector3;
  normal: Vector3;
  collider: Collider | null;
}

export function makeHit(): SurfaceHit {
  return { toi: 0, point: new Vector3(), normal: new Vector3(), collider: null };
}

const Y = new Vector3(0, 1, 0);

/**
 * Rapier is used for three things only: static and moving scene geometry, character sweeps, and queries.
 * Queries see geometry as of the last `step()`, so the world is stepped once per simulation step even
 * though it contains no dynamic bodies.
 */
export class Physics {
  readonly world: RAPIER.World;
  readonly kcc: RAPIER.KinematicCharacterController;
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  private readonly walkable = new Set<number>();
  private readonly q = new Quaternion();

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = DT;
    this.kcc = this.world.createCharacterController(0.08);
    this.kcc.setSlideEnabled(true);
    this.kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.kcc.setMinSlopeSlideAngle((60 * Math.PI) / 180);
  }

  addStaticBox(center: Vector3, half: Vector3, rotation?: Quaternion, walkable = true): Collider {
    return this.addBox(null, center, half, rotation, walkable);
  }

  addKinematicBox(center: Vector3, half: Vector3, walkable = true): { body: RigidBody; collider: Collider } {
    const body = this.addKinematicBody(center);
    const collider = this.addBox(body, new Vector3(), half, undefined, walkable);
    return { body, collider };
  }

  /** A body that is moved by setting where it will be next step (「渡」's hull and limbs). */
  addKinematicBody(center: Vector3): RigidBody {
    return this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(center.x, center.y, center.z),
    );
  }

  /** A box on a body (its offset is in the body's frame), or on nothing when `body` is null. */
  addBox(body: RigidBody | null, center: Vector3, half: Vector3, rotation?: Quaternion, walkable = true): Collider {
    const desc = RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z);
    if (rotation) desc.setRotation(rotation);
    const c = this.world.createCollider(desc, body ?? undefined);
    if (walkable) this.walkable.add(c.handle);
    return c;
  }

  /** A free capsule (no body) for a character; its axis is local Y. */
  addCapsule(halfHeight: number, radius: number): Collider {
    return this.world.createCollider(RAPIER.ColliderDesc.capsule(halfHeight, radius));
  }

  isWalkable(c: Collider | null): boolean {
    return c !== null && this.walkable.has(c.handle);
  }

  step(): void {
    this.world.step();
  }

  castRay(origin: Vector3, dir: Vector3, maxToi: number, exclude: Collider | null, out: SurfaceHit): SurfaceHit | null {
    this.ray.origin = origin;
    this.ray.dir = dir;
    const h = this.world.castRayAndGetNormal(this.ray, maxToi, true, undefined, undefined, exclude ?? undefined);
    if (!h) return null;
    out.toi = h.timeOfImpact;
    out.point.copy(dir).multiplyScalar(h.timeOfImpact).add(origin);
    out.normal.set(h.normal.x, h.normal.y, h.normal.z);
    out.collider = h.collider;
    return out;
  }

  /** Closest point on any collider. The normal points from the surface toward `point`. */
  nearestSurface(point: Vector3, maxDist: number, exclude: Collider | null, out: SurfaceHit): SurfaceHit | null {
    const p = this.world.projectPoint(point, true, undefined, undefined, exclude ?? undefined);
    if (!p || p.isInside) return null;
    out.point.set(p.point.x, p.point.y, p.point.z);
    out.normal.copy(point).sub(out.point);
    const d = out.normal.length();
    if (d > maxDist || d < 1e-6) return null;
    out.normal.multiplyScalar(1 / d);
    out.toi = d;
    out.collider = p.collider;
    return out;
  }

  /** Orient a capsule so its axis lies along `up`. */
  alignCapsule(c: Collider, pos: Vector3, up: Vector3): void {
    this.q.setFromUnitVectors(Y, up);
    c.setTranslation(pos);
    c.setRotation(this.q);
  }
}
