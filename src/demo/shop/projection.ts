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
 * each picture tells. Then the point uses the other picture, or one more from
 * the same place where everything loose is left out and only its shadow is
 * there. If all of these miss, the picture of the shelves or of the whole shop has
 * it, or a simple baked texture as a last resort.
 */
import { Matrix4, ShaderMaterial, type Texture, type Vector2 } from "three";

interface Shot { picture: Texture; depth: Texture }

export interface Plate extends Shot {
  /** World space to the picture. */
  matrix: Matrix4;
  /** The same view without the things that stand in it. */
  behind: Shot;
}

export const NEAR = 0.3;
export const FAR = 12;
/** How far colors run at an outline, in points of the depth map. */
const REACH = 2.2;

const vertexShader = /* glsl */ `
  uniform mat4 restMatrix, matrixA, matrixB, matrixC, matrixD;
  varying vec4 vInA, vInB, vInC, vInD;
  varying vec2 vUv;
  varying float vZ;
  #ifdef PAPER
    uniform float slot;
    // Paper bends down where it leaves the printer, whichever part that is.
    float bend(float z) {
      float t = max(0.0, 1.0 - (z - slot) / 0.1);
      return 0.016 * t * t;
    }
  #endif
  void main() {
    // Colors come from where the thing rests, so light sticks to it while it moves.
    vec4 rest = restMatrix * vec4(position, 1.0);
    vInA = matrixA * rest;
    vInB = matrixB * rest;
    vInC = matrixC * rest;
    vInD = matrixD * rest;
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vZ = world.z;
    #ifdef PAPER
      world.y += bend(world.z) - bend(rest.z);
    #endif
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  #define REACH ${REACH}
  uniform sampler2D pictureA, pictureB, depthA, depthB, behindA, behindB, behindDepthA, behindDepthB, pictureC, depthC, pictureD, depthD, baked, print;
  uniform vec2 texel;
  uniform float blend, slot, glow;
  varying vec4 vInA, vInB, vInC, vInD;
  varying vec2 vUv;
  varying float vZ;

  float metres(float depth) {
    return ${(NEAR * FAR).toFixed(2)} / (${FAR.toFixed(1)} - depth * ${(FAR - NEAR).toFixed(1)});
  }

  // 1 where the picture shows this very point, 0 where something else was in front.
  // Next to an outline the colors of two things have run together in the picture.
  // "at" moves away from it, toward the neighbors that are as deep as this point.
  float seen(sampler2D depth, vec4 inPicture, inout vec2 at) {
    vec2 edge = min(at, 1.0 - at);
    if (inPicture.w <= 0.0 || min(edge.x, edge.y) <= 0.0) return 0.0;
    float reach = 0.014 * inPicture.w;
    float behind = inPicture.w - metres(texture2D(depth, at).r);
    if (behind > reach) return 0.0;
    vec4 same = step(abs(inPicture.w - vec4(
      metres(texture2D(depth, at + texel * vec2(-REACH, -REACH)).r), metres(texture2D(depth, at + texel * vec2(REACH, -REACH)).r),
      metres(texture2D(depth, at + texel * vec2(-REACH, REACH)).r), metres(texture2D(depth, at + texel * vec2(REACH, REACH)).r)
    )), vec4(reach));
    float count = dot(same, vec4(1.0));
    // Alone among its neighbors: something thin, like a shelf seen from the side. Take the very spot.
    if (count < 0.5 && behind < -reach) return 0.0;
    at += texel * REACH * vec2(dot(same, vec4(-1, 1, -1, 1)), dot(same, vec4(-1, -1, 1, 1))) / max(count, 1.0);
    return smoothstep(0.0, 0.045, min(edge.x, edge.y));
  }

  vec4 look(sampler2D picture, sampler2D depth, vec4 inPicture, vec2 at, mat2 step, float weight) {
    float part = seen(depth, inPicture, at) * weight;
    return vec4(textureGrad(picture, at, step[0], step[1]).rgb, 1.0) * part;
  }

  void main() {
    #ifdef PAPER
      if (vZ < slot) discard;
    #endif
    vec2 atA = vInA.xy / vInA.w * 0.5 + 0.5;
    vec2 atB = vInB.xy / vInB.w * 0.5 + 0.5;
    mat2 stepA = mat2(dFdx(atA), dFdy(atA));
    mat2 stepB = mat2(dFdx(atB), dFdy(atB));
    vec2 atC = vInC.xy / vInC.w * 0.5 + 0.5;
    mat2 stepC = mat2(dFdx(atC), dFdy(atC));
    vec2 atD = vInD.xy / vInD.w * 0.5 + 0.5;
    mat2 stepD = mat2(dFdx(atD), dFdy(atD));
    vec4 color = vec4(0.0);
    // Each of the two pictures has its share. Where it could not see the room, the
    // picture without the loose things fills in.
    if (blend < 0.999) {
      color += look(pictureA, depthA, vInA, atA, stepA, 1.0 - blend);
      #ifdef ROOM
        float missing = 1.0 - blend - color.a;
        if (missing > 0.001) color += look(behindA, behindDepthA, vInA, atA, stepA, missing);
      #endif
    }
    if (blend > 0.001) {
      vec4 other = look(pictureB, depthB, vInB, atB, stepB, blend);
      #ifdef ROOM
        float missing = blend - other.a;
        if (missing > 0.001) other += look(behindB, behindDepthB, vInB, atB, stepB, missing);
      #endif
      color += other;
    }
    // Hardly seen by either: the picture of the shelves, then the one of the whole shop, mixed in softly.
    if (color.a < 0.3) color += look(pictureC, depthC, vInC, atC, stepC, 0.3 - color.a);
    if (color.a < 0.3) color += look(pictureD, depthD, vInD, atD, stepD, 0.3 - color.a);
    #ifdef PRINT
      color += vec4(vec3(0.86, 0.85, 0.82), 1.0) * 0.000004;
      vec3 ink = texture2D(print, vUv).rgb;
      #ifdef PAPER
        ink *= 1.06;
      #endif
      gl_FragColor = vec4(mix(color.rgb / color.a * ink, ink + color.rgb / color.a * 0.06, glow), 1.0);
    #else
      color += vec4(texture2D(baked, vUv).rgb, 1.0) * 0.000004;
      gl_FragColor = vec4(color.rgb / color.a, 1.0);
    #endif
  }
`;

interface Options {
  baked?: Texture;
  /** Something drawn on top: a label, a page, a screen. */
  print?: Texture;
  /** The room is what stays when everything loose is taken out. */
  kind?: "room" | "surface" | "print" | "paper";
  /** 1 for a screen that shines by itself. */
  glow?: number;
  texel: Vector2;
}

export function createProjection({ baked, print, kind = "surface", glow = 0, texel }: Options) {
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines: { ...(print && { PRINT: "" }), ...(kind === "paper" && { PAPER: "" }), ...(kind === "room" && { ROOM: "" }) },
    uniforms: {
      restMatrix: { value: new Matrix4() },
      matrixA: { value: new Matrix4() }, matrixB: { value: new Matrix4() }, matrixC: { value: new Matrix4() }, matrixD: { value: new Matrix4() },
      pictureA: { value: null }, pictureB: { value: null },
      depthA: { value: null }, depthB: { value: null },
      behindA: { value: null }, behindB: { value: null },
      behindDepthA: { value: null }, behindDepthB: { value: null },
      pictureC: { value: null }, depthC: { value: null },
      pictureD: { value: null }, depthD: { value: null },
      baked: { value: baked ?? null }, print: { value: print ?? null },
      texel: { value: texel }, blend: { value: 0 }, slot: { value: -100 }, glow: { value: glow },
    },
  });
  const { uniforms } = material;
  return {
    material,
    /** Mixes two pictures. `blend` 0 is all `a`, 1 is all `b`. */
    use(a: Plate, b: Plate, blend: number) {
      uniforms.pictureA.value = a.picture;
      uniforms.depthA.value = a.depth;
      uniforms.matrixA.value = a.matrix;
      uniforms.behindA.value = a.behind.picture;
      uniforms.behindDepthA.value = a.behind.depth;
      uniforms.pictureB.value = b.picture;
      uniforms.depthB.value = b.depth;
      uniforms.matrixB.value = b.matrix;
      uniforms.behindB.value = b.behind.picture;
      uniforms.behindDepthB.value = b.behind.depth;
      uniforms.blend.value = blend;
    },
    /** Where to look when a flight passes something that neither of the two has in view. */
    fallBackTo(c: Plate, d: Plate) {
      uniforms.pictureC.value = c.picture;
      uniforms.depthC.value = c.depth;
      uniforms.matrixC.value = c.matrix;
      uniforms.pictureD.value = d.picture;
      uniforms.depthD.value = d.depth;
      uniforms.matrixD.value = d.matrix;
    },
  };
}

export type Projection = ReturnType<typeof createProjection>;
