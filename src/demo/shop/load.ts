/** Fetches everything the scene needs. */
import { BufferAttribute, BufferGeometry, ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Texture } from "three";
import { loadBrew } from "./brew";
import type { Pose } from "./story";

type Vec3 = [number, number, number];

/** Where a picture was taken from. `x` and `y` are its edges, one metre in front of the camera. */
export interface PoseData { p: Vec3; q: [number, number, number, number]; x: [number, number]; y: [number, number] }

interface MeshData { name: string; at: Vec3; min: Vec3; size: Vec3; vertices: number; indices: number }

interface ModelData {
  poses: Record<Pose, PoseData>;
  screen: number[];
  tags: number[][];
  paper: { w: number; h: number };
  meshes: MeshData[];
}

export const PICTURES = ["wide", "wide_after", "shelf", "tablet", "order", "order_paper", "order_bare", "wide_behind", "shelf_behind", "tablet_behind", "order_behind"] as const;
export type Picture = (typeof PICTURES)[number];

export interface ShopAssets {
  data: ModelData;
  shapes: Map<string, { shape: BufferGeometry; at: Vec3 }>;
  pictures: Record<Picture, Texture>;
  room: Texture;
  stock: Texture;
  /** The glass that fills with coffee, for the screen while it loads. */
  brew: CanvasImageSource;
}

/**
 * The model is packed small: every number is 16 bits, positions as a fraction
 * of the size of their mesh. A tenth of a millimetre is close enough here.
 * The file is also zipped, which halves it.
 */
export function unpack(buffer: ArrayBuffer): Pick<ShopAssets, "data" | "shapes"> {
  const header = new Uint32Array(buffer, 0, 1)[0];
  const data = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, header))) as ModelData;
  const shapes: ShopAssets["shapes"] = new Map();
  let offset = 4 + header;
  const take = <T>(View: new (buffer: ArrayBuffer, offset: number, length: number) => T, length: number, bytes: number): T => {
    const part = new View(buffer, offset, length);
    offset += Math.ceil((length * bytes) / 4) * 4;
    return part;
  };
  for (const { name, at, min, size, vertices, indices } of data.meshes) {
    const packed = take(Uint16Array, vertices * 3, 2);
    const uv = take(Uint16Array, vertices * 2, 2);
    const index = vertices > 65535 ? take(Uint32Array, indices, 4) : take(Uint16Array, indices, 2);
    const position = new Float32Array(vertices * 3);
    for (let i = 0; i < position.length; i += 1) position[i] = min[i % 3] + (packed[i] / 65535) * size[i % 3];
    const shape = new BufferGeometry();
    shape.setAttribute("position", new BufferAttribute(position, 3));
    shape.setAttribute("uv", new BufferAttribute(uv, 2, true));
    shape.setIndex(new BufferAttribute(index, 1));
    shapes.set(name, { shape, at });
  }
  return { data, shapes };
}

/** Colors are used as they are in the file: nothing in the scene computes light. */
export function asPicture(texture: Texture, isBaked = false): Texture {
  texture.colorSpace = NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = isBaked ? 1 : 4;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

/** `onProgress` hears how much is here, 0 to 1. */
export async function loadShop(base: string, onProgress: (part: number) => void): Promise<ShopAssets> {
  // Image bitmaps are unpacked away from the main thread, so the page stays free while they load.
  const images = new ImageBitmapLoader();
  const upsideDown = new ImageBitmapLoader();
  upsideDown.setOptions({ premultiplyAlpha: "none", imageOrientation: "flipY" });
  const picture = async (name: string) => asPicture(new Texture(await upsideDown.loadAsync(`${base}${name}.webp`)));
  const baked = async (name: string) => asPicture(new Texture(await images.loadAsync(`${base}${name}.webp`)), true);
  const model = fetch(`${base}shop.bin`).then((response) => {
    if (!response.ok || !response.body) throw new Error(`shop.bin: ${response.status}`);
    return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  });
  const wanted = PICTURES.length + 4;
  let here = 0;
  const count = <T>(file: Promise<T>) => file.then((result) => {
    here += 1;
    onProgress(here / wanted);
    return result;
  });
  const [brew, buffer, room, stock, pictures] = await Promise.all([
    count(loadBrew()), count(model), count(baked("room")), count(baked("stock")), Promise.all(PICTURES.map((name) => count(picture(name)))),
  ]);
  return {
    ...unpack(buffer),
    brew,
    room,
    stock,
    pictures: Object.fromEntries(PICTURES.map((name, i) => [name, pictures[i]])) as Record<Picture, Texture>,
  };
}
