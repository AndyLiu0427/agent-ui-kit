/**
 * The trick that makes the shop look real and still run fast.
 *
 * Blender renders a few finished pictures of the shop, with every reflection
 * and soft shadow. In the browser the 3D model is wrapped in them: each point
 * asks "where was I in that picture?" and takes the color from there. At the
 * camera positions of the pictures the result is the picture itself. In
 * between, two pictures are mixed, so the camera can move freely.
 *
 * A point may have been hidden behind something in a picture. A depth map of
 * each picture tells, and then the point uses the other picture, the picture of
 * the whole shop, or a simple baked texture as a last resort.
 */
import { Matrix4, ShaderMaterial, type Texture, type Vector2 } from "three";

export interface Plate {
  picture: Texture;
  depth: Texture;
  /** World space to the picture. */
  matrix: Matrix4;
}

export const NEAR = 0.3;
export const FAR = 12;

const vertexShader = /* glsl */ `
  uniform mat4 restMatrix, matrixA, matrixB, matrixC;
  varying vec4 vInA, vInB, vInC;
  varying vec2 vUv;
  varying float vZ;
  void main() {
    // Colors come from where the thing rests, so light sticks to it while it moves.
    vec4 rest = restMatrix * vec4(position, 1.0);
    vInA = matrixA * rest;
    vInB = matrixB * rest;
    vInC = matrixC * rest;
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vZ = world.z;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D pictureA, pictureB, pictureC, depthA, depthB, depthC, baked, print;
  uniform vec2 texel;
  uniform float blend, slot, glow, outline;
  varying vec4 vInA, vInB, vInC;
  varying vec2 vUv;
  varying float vZ;

  float metres(float depth) {
    return ${(NEAR * FAR).toFixed(2)} / (${FAR.toFixed(1)} - depth * ${(FAR - NEAR).toFixed(1)});
  }

  // 1 where the picture shows this very point, 0 where something else was in front.
  float seen(sampler2D depth, vec4 inPicture, vec2 at) {
    vec2 edge = min(at, 1.0 - at);
    if (inPicture.w <= 0.0 || min(edge.x, edge.y) <= 0.0) return 0.0;
    float mine = inPicture.w;
    vec4 behind = mine - vec4(
      metres(texture2D(depth, at + texel * vec2(-1.2, -1.2)).r), metres(texture2D(depth, at + texel * vec2(1.2, -1.2)).r),
      metres(texture2D(depth, at + texel * vec2(-1.2, 1.2)).r), metres(texture2D(depth, at + texel * vec2(1.2, 1.2)).r)
    );
    vec4 off = abs(behind);
    float isIt = 1.0 - smoothstep(0.018, 0.03, min(min(off.x, off.y), min(off.z, off.w)));
    // Next to the outline of something nearer, its color has leaked in. While the camera flies, use anything else.
    float leak = smoothstep(0.02, 0.04, max(max(behind.x, behind.y), max(behind.z, behind.w)));
    return isIt * mix(1.0, outline, leak) * smoothstep(0.0, 0.015, min(edge.x, edge.y));
  }

  void main() {
    #ifdef PAPER
      if (vZ < slot) discard;
    #endif
    vec4 color = vec4(0.0);
    if (blend < 0.999) {
      vec2 at = vInA.xy / vInA.w * 0.5 + 0.5;
      color += vec4(texture2D(pictureA, at).rgb, 1.0) * seen(depthA, vInA, at) * max(1.0 - blend, 0.004);
    }
    if (blend > 0.001) {
      vec2 at = vInB.xy / vInB.w * 0.5 + 0.5;
      color += vec4(texture2D(pictureB, at).rgb, 1.0) * seen(depthB, vInB, at) * max(blend, 0.004);
    }
    if (color.a < 0.1) {
      vec2 at = vInC.xy / vInC.w * 0.5 + 0.5;
      color += vec4(texture2D(pictureC, at).rgb, 1.0) * seen(depthC, vInC, at) * 0.004;
    }
    #ifdef PRINT
      color += vec4(vec3(0.86, 0.85, 0.82), 1.0) * 0.0004;
      vec3 ink = texture2D(print, vUv).rgb;
      #ifdef PAPER
        ink *= 1.06;
      #endif
      gl_FragColor = vec4(mix(color.rgb / color.a * ink, ink + color.rgb / color.a * 0.06, glow), 1.0);
    #else
      color += vec4(texture2D(baked, vUv).rgb, 1.0) * 0.0004;
      gl_FragColor = vec4(color.rgb / color.a, 1.0);
    #endif
  }
`;

interface Options {
  baked?: Texture;
  /** Something drawn on top: a label, a page, a screen. */
  print?: Texture;
  kind?: "surface" | "print" | "paper";
  /** 1 for a screen that shines by itself. */
  glow?: number;
  texel: Vector2;
}

export function createProjection({ baked, print, kind = "surface", glow = 0, texel }: Options) {
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines: { ...(kind !== "surface" && { PRINT: "" }), ...(kind === "paper" && { PAPER: "" }) },
    uniforms: {
      restMatrix: { value: new Matrix4() },
      matrixA: { value: new Matrix4() }, matrixB: { value: new Matrix4() }, matrixC: { value: new Matrix4() },
      pictureA: { value: null }, pictureB: { value: null }, pictureC: { value: null },
      depthA: { value: null }, depthB: { value: null }, depthC: { value: null },
      baked: { value: baked ?? null }, print: { value: print ?? null },
      texel: { value: texel }, blend: { value: 0 }, outline: { value: 1 }, slot: { value: -100 }, glow: { value: glow },
    },
  });
  const { uniforms } = material;
  return {
    material,
    /** Mixes two pictures. `blend` 0 is all `a`, 1 is all `b`. `outline` is how far to trust the edges of things in them. */
    use(a: Plate, b: Plate, blend: number, outline = 1) {
      uniforms.pictureA.value = a.picture;
      uniforms.depthA.value = a.depth;
      uniforms.matrixA.value = a.matrix;
      uniforms.pictureB.value = b.picture;
      uniforms.depthB.value = b.depth;
      uniforms.matrixB.value = b.matrix;
      uniforms.blend.value = blend;
      uniforms.outline.value = outline;
    },
    /** Where to look when neither of the two shows a point. */
    fallBackTo(c: Plate) {
      uniforms.pictureC.value = c.picture;
      uniforms.depthC.value = c.depth;
      uniforms.matrixC.value = c.matrix;
    },
  };
}

export type Projection = ReturnType<typeof createProjection>;
