import { Color, type Node } from 'three/webgpu';
import { Fn, faceDirection, normalView, positionView, vec2, vec3 } from 'three/tsl';

export type N = Node<'float'>;
export type V3 = Node<'vec3'>;

/** Linear-space vec3 node from an sRGB hex colour. */
export const hex = (h: number): V3 => {
  const c = new Color(h);
  return vec3(c.r, c.g, c.b);
};

/**
 * Bump mapping from a procedural height, on top of another view-space normal (Mikkelsen, "Bump Mapping
 * Unparametrized Surfaces on the GPU"). three's own bumpMap() only takes a texture node; this takes any
 * float node. The height is in metres.
 */
export const bumpNormalOn = Fn(([height, scale, base]: [N, N, V3]) => {
  const dh = vec2(height.dFdx(), height.dFdy()).mul(scale);
  const sx = positionView.dFdx();
  const sy = positionView.dFdy();
  const r1 = sy.cross(base);
  const r2 = base.cross(sx);
  const det = sx.dot(r1).mul(faceDirection);
  const grad = det.sign().mul(dh.x.mul(r1).add(dh.y.mul(r2)));
  return det.abs().mul(base).sub(grad).normalize();
});

export const bumpNormal = Fn(([height, scale]: [N, N]) => bumpNormalOn(height, scale, normalView as unknown as V3));
