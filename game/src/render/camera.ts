import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';

/** The camera can sit from 3 metres behind a machine to 100 000 kilometres above the planet. */
export const ZOOM_MIN = 3;
export const ZOOM_MAX = 1e8;
/** The fastest the camera travels through the scales, in e-folds per second (about 150x a second). */
const ZOOM_SPEED = 5;
/** How quickly the camera settles into a walker's head, and out of it again, in e-folds per second. */
const EYE_SPEED = 7;

const UP = new Vector3(0, 1, 0);
const ORIGIN = new Vector3();
/* The two poses the camera blends between, and the scratch objects they are built with. */
const rigPos = new Vector3();
const rigQuat = new Quaternion();
const eyeQuat = new Quaternion();
const eyeDir = new Vector3();
const look = new Matrix4();
const gathered = new Vector3();

/**
 * One camera for every scale: a focus point on the ground, a heading, a tilt and a distance that goes
 * from a few metres to a hundred thousand kilometres without ever cutting (docs/02 §1, docs/03 §4.2).
 * What is drawn changes with the distance; the camera itself is continuous.
 *
 * The same camera also goes into a walker's head: a second pose (eyePos, eyeYaw, eyePitch) that the rig
 * pose is blended toward by eyeK. Going in and coming out is a glide of half a second, not a cut.
 */
export class ZoomRig {
  readonly focus = new Vector3();
  /** Heading in radians: 0 looks toward +Z. */
  yaw = 0.6;
  /** Tilt below the horizon in radians. */
  pitch = 0.95;
  dist = 420;

  /** True while the camera belongs to a walker's eyes instead of to the rig. */
  eye = false;
  /** 0 with the rig, 1 in the head. */
  eyeK = 0;
  /** Where the eyes are, in the world's coordinates. */
  readonly eyePos = new Vector3();
  /** Which way the eyes look: the same convention as yaw and pitch. */
  eyeYaw = 0;
  eyePitch = 0;

  /** True while a cutscene holds the camera at a point of its own, looking at another (lookFrom). */
  free = false;
  readonly freePos = new Vector3();
  readonly freeLook = new Vector3();
  /** The farthest a free camera draws; 0 leaves it to the distance. */
  private freeFar = 0;

  private tYaw = 0.6;
  private tPitch = 0.95;
  private tDist = 420;
  private readonly tFocus = new Vector3();
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();

  /** Aim at a state; the rig eases toward it, so a change of mode is a glide and not a cut. */
  target(dist: number, yaw: number, pitch: number, focus?: Vector3): void {
    this.tDist = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, dist));
    this.tYaw = yaw;
    this.tPitch = Math.min(1.5, Math.max(0.05, pitch));
    if (focus) this.tFocus.copy(focus);
  }

  /**
   * Put the camera somewhere this frame and make that its target too: the pose a cutscene drives, frame
   * by frame, without the easing the player's own camera moves with. The walker's head is left alone.
   */
  set(dist: number, yaw: number, pitch: number, focus: Vector3): void {
    this.target(dist, yaw, pitch, focus);
    this.dist = this.tDist;
    this.yaw = this.tYaw;
    this.pitch = this.tPitch;
    this.focus.copy(this.tFocus);
  }

  /**
   * Take the camera off the rig for this frame: stand at `pos`, look at `look`. The rig keeps its own pose
   * underneath, untouched, and gets the camera back with release().
   */
  lookFrom(pos: Vector3, look: Vector3, far = 0): void {
    this.free = true;
    this.freePos.copy(pos);
    this.freeLook.copy(look);
    this.freeFar = far;
  }

  release(): void {
    this.free = false;
  }

  /** Jump straight to the target (loading, tests). */
  snap(): void {
    this.dist = this.tDist;
    this.yaw = this.tYaw;
    this.pitch = this.tPitch;
    this.focus.copy(this.tFocus);
    this.eyeK = this.eye ? 1 : 0;
  }

  get targetDist(): number {
    return this.tDist;
  }

  get targetYaw(): number {
    return this.tYaw;
  }

  get targetPitch(): number {
    return this.tPitch;
  }

  get targetFocus(): Vector3 {
    return this.tFocus;
  }

  /** The distance the picture is drawn for: the rig's own, drawn in to nothing in the head. */
  get viewDist(): number {
    if (this.free) return Math.max(1, this.freePos.distanceTo(this.freeLook));
    return this.dist * (1 - this.eyeK);
  }

  /** The point the shadows and the weather gather around: the rig's focus, or the head. */
  get viewFocus(): Vector3 {
    if (this.free) return gathered.copy(this.freeLook);
    return gathered.copy(this.focus).lerp(this.eyePos, this.eyeK);
  }

  /** Wheel steps: positive zooms out. */
  zoomBy(steps: number): void {
    this.tDist = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, this.tDist * Math.exp(steps * 0.16)));
  }

  /**
   * Slide the focus over the ground, relative to the heading. The camera looks along
   * (sin yaw, cos yaw), so screen-right is (-cos yaw, sin yaw) and forward is (sin yaw, cos yaw).
   */
  pan(right: number, forward: number): void {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    this.tFocus.x += -right * c + forward * s;
    this.tFocus.z += right * s + forward * c;
  }

  /** Positive yaw turns the view to the right; positive pitch tilts it further down. */
  turn(dyaw: number, dpitch: number): void {
    this.tYaw -= dyaw;
    this.tPitch = Math.min(1.5, Math.max(0.05, this.tPitch + dpitch));
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 10);
    /*
     * Distance eases in log space so every zoom step feels the same at any scale, and it never travels
     * faster than ZOOM_SPEED: a jump from the ground to orbit is a glide of a few seconds, not a cut.
     */
    const cap = ZOOM_SPEED * dt;
    let step = (Math.log(this.tDist) - Math.log(this.dist)) * k;
    if (step > cap) step = cap;
    else if (step < -cap) step = -cap;
    this.dist = Math.exp(Math.log(this.dist) + step);
    this.yaw += (this.tYaw - this.yaw) * k;
    this.pitch += (this.tPitch - this.pitch) * k;
    this.focus.lerp(this.tFocus, k);
    const into = this.eye ? 1 : 0;
    if (this.eyeK !== into) {
      this.eyeK += (into - this.eyeK) * (1 - Math.exp(-dt * EYE_SPEED));
      if (Math.abs(into - this.eyeK) < 1e-3) this.eyeK = into;
    }
  }

  /** Place a camera at the rig's position and give it depth limits that suit the distance. */
  apply(camera: PerspectiveCamera): void {
    if (this.free) {
      camera.position.copy(this.freePos);
      look.lookAt(this.freePos, this.freeLook, UP);
      camera.quaternion.setFromRotationMatrix(look);
      const d = this.viewDist;
      const near = Math.max(0.2, d * 0.006);
      const far = this.freeFar > 0 ? this.freeFar : Math.min(1e12, d * 3000 + 1e5);
      if (camera.near !== near || camera.far !== far) {
        camera.near = near;
        camera.far = far;
        camera.updateProjectionMatrix();
      }
      return;
    }
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    rigPos.set(
      this.focus.x - Math.sin(this.yaw) * cp * this.dist,
      this.focus.y + sp * this.dist,
      this.focus.z - Math.cos(this.yaw) * cp * this.dist,
    );
    look.lookAt(rigPos, this.focus, UP);
    rigQuat.setFromRotationMatrix(look);
    if (this.eyeK > 0) {
      /* Smoothstep, so the dive starts and ends gently instead of at a constant rate. */
      const k = this.eyeK * this.eyeK * (3 - 2 * this.eyeK);
      const ce = Math.cos(this.eyePitch);
      eyeDir.set(Math.sin(this.eyeYaw) * ce, -Math.sin(this.eyePitch), Math.cos(this.eyeYaw) * ce);
      look.lookAt(ORIGIN, eyeDir, UP);
      eyeQuat.setFromRotationMatrix(look);
      camera.position.copy(rigPos).lerp(this.eyePos, k);
      camera.quaternion.copy(rigQuat).slerp(eyeQuat, k);
    } else {
      camera.position.copy(rigPos);
      camera.quaternion.copy(rigQuat);
    }
    const d = this.viewDist;
    const near = Math.max(0.1, d * 0.01);
    const far = Math.min(1e12, d * 5000 + 1e5);
    if (camera.near !== near || camera.far !== far) {
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
  }

  /** Where a screen point (in NDC, -1..1) meets the ground plane. False when it looks at the sky. */
  pickGround(camera: PerspectiveCamera, ndcX: number, ndcY: number, out: Vector3): boolean {
    const a = this.tmp.set(ndcX, ndcY, -1).unproject(camera);
    const b = this.tmp2.set(ndcX, ndcY, 1).unproject(camera);
    const dy = b.y - a.y;
    if (Math.abs(dy) < 1e-9) return false;
    const t = -a.y / dy;
    if (t < 0) return false;
    out.set(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t);
    return true;
  }
}
