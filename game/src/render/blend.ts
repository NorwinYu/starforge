import { AddEquation, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, ZeroFactor, type Material } from 'three';

/**
 * Light that only adds to what is under it. The near layer is composited over the sky by its alpha, so a
 * surface that adds light must leave that alpha alone: with the stock additive state the alpha of what it
 * draws on is added to, goes past one, and the composite comes out as (near x 2 - sky).
 */
export function addLight<T extends Material>(m: T): T {
  m.transparent = true;
  m.depthWrite = false;
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = OneFactor;
  m.blendDst = OneFactor;
  m.blendSrcAlpha = ZeroFactor;
  m.blendDstAlpha = OneFactor;
  return m;
}

/**
 * Ordinary see-through paint, which can darken what is under it as well as light it (a warning on bright
 * snow has to). Like addLight it leaves the alpha of the near layer alone.
 */
export function overlay<T extends Material>(m: T): T {
  m.transparent = true;
  m.depthWrite = false;
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = SrcAlphaFactor;
  m.blendDst = OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = ZeroFactor;
  m.blendDstAlpha = OneFactor;
  return m;
}
