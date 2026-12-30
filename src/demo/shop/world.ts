/** Puts the shop together and draws it. How it gets its look is in projection.ts. */
import {
  CanvasTexture, DepthTexture, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, NoColorSpace, PerspectiveCamera,
  PlaneGeometry, Quaternion, RedFormat, Scene, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type Texture, type WebGLRenderer,
} from "three";
import { PICTURES, type Picture, type PoseData, type ShopAssets } from "./load";
import { paintPaper, paintScreen, paintTag, paintShade, paintEdgeShade, type MakeCanvas } from "./paint";
import { createProjection, FAR, NEAR, type Plate, type Projection } from "./projection";
import { flightAt, itemAt, paperAt, restockedAt, ROWS, screenAt, stampAt, STOCKED, tagAt, type Pose, type ShopView, type TagState } from "./story";

export interface ShopLook {
  /** -1 to 1 on both axes. Moves the head a little. */
  pointer?: { x: number; y: number };
  /** Reduced motion: cut from place to place, and let nothing fall or fly. */
  isCalm?: boolean;
}

export interface ShopWorld {
  /** How many pixels are behind the panel on the right, and behind the bar at the bottom. */
  resize: (width: number, height: number, covered?: { right: number; bottom: number }) => void;
  render: (view: ShopView, look?: ShopLook) => void;
  /** Where the stamp is on the canvas, in pixels. */
  stampOnScreen: () => { x: number; y: number; radius: number };
  /** The graphics card can lose everything, for example when a phone sleeps. This makes the depth maps again. */
  restore: () => void;
  dispose: () => void;
}

/** The pictures were taken a little wider than needed, so there is room to move the head. */
const SPARE = 1.12;
/** A low, wide window cuts the picture. This much above its middle must stay: the sign, and the top shelf. */
const KEEP: Partial<Record<Pose, number>> = { wide: 0.4, shelf: 0.39 };
/** Kept free at the edges of a picture, so moving the head never shows where it ends. */
const MARGIN = 0.026;
const DEPTH_SIZE = 1536;
/** How far the paper is pulled back into the printer before it comes out, and where the slot is. */
const SLOT_Z = 1.523;
/** How far the soft shadow of the paper reaches. */
const EDGE = 0.018;
/** Metres from the camera to what it looks at. From closer by, the head moves less. */
const REACH: Record<Pose, number> = { wide: 3.5, shelf: 2.5, tablet: 0.8, order: 0.9 };
/** Where the stamp lands, seen from the middle of the paper. */
const MARK = { x: 0.032, z: 0.083 };

const makeCanvas: MakeCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const poseOf = (name: Picture) => name.split("_")[0] as Pose;
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** Lets the browser draw a frame before the next piece of work, so the page never stops while the shop is built. */
const breathe = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

/** The page's font has to be there first: the words in the shop are painted once. */
export async function createShopWorld(renderer: WebGLRenderer, assets: ShopAssets, onProgress: (part: number) => void = () => {}, newCanvas: MakeCanvas = makeCanvas): Promise<ShopWorld> {
  const { data, shapes, pictures } = assets;
  const scene = new Scene();
  scene.matrixWorldAutoUpdate = true;
  const disposables: { dispose: () => void }[] = [assets.room, assets.stock, ...Object.values(pictures)];
  const keep = <T extends { dispose: () => void }>(thing: T): T => {
    disposables.push(thing);
    return thing;
  };
  const texel = new Vector2(1 / DEPTH_SIZE, 1.6 / DEPTH_SIZE);
  const project = (options: Omit<Parameters<typeof createProjection>[0], "texel">): Projection => {
    const projection = createProjection({ ...options, texel });
    keep(projection.material);
    return projection;
  };

  // ---------- things ----------

  const place = (name: string, projection: Projection): Mesh => {
    const entry = shapes.get(name);
    if (!entry) throw new Error(`The model has no ${name}`);
    const mesh = new Mesh(keep(entry.shape), projection.material);
    mesh.name = name;
    mesh.position.set(...entry.at);
    // The camera is always inside the shop, and every mesh is small or everywhere.
    mesh.frustumCulled = name !== "room";
    scene.add(mesh);
    return mesh;
  };
  /** Each thing needs its own material, because each has its own resting place. */
  const rest = (mesh: Mesh, projection: Projection) => {
    mesh.updateMatrixWorld();
    projection.material.uniforms.restMatrix.value.copy(mesh.matrixWorld);
  };

  const roomLook = project({ kind: "room", baked: assets.room });
  const room = place("room", roomLook);
  rest(room, roomLook);
  /** Everything that stands in the room and never moves. */
  const propsLook = project({ baked: assets.room });
  const props = place("props", propsLook);
  rest(props, propsLook);

  const items = [...shapes.keys()].filter((name) => name.startsWith("item_")).map((name) => {
    const look = project({ baked: assets.stock });
    const mesh = place(name, look);
    rest(mesh, look);
    const [row, spot] = name.slice(5).split("_").map(Number);
    return { mesh, look, row, spot, restingY: mesh.position.y, isStocked: spot < STOCKED[row] };
  });

  const stampLook = project({ baked: assets.stock });
  const stamp = place("stamp", stampLook);
  rest(stamp, stampLook);
  const pad = stamp.position.clone();

  // ---------- things with words on them ----------

  const paintings: Texture[] = [];
  const painted = (width: number, height: number) => {
    const canvas = newCanvas(width, height);
    const texture = keep(new CanvasTexture(canvas));
    texture.colorSpace = NoColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    paintings.push(texture);
    return { canvas, texture };
  };

  const tagShape = keep(new PlaneGeometry(0.16, 0.064));
  const states: TagState[] = ["blank", "counted", "short", "enough", "filled"];
  const tags = data.tags.map((matrix) => {
    const faces = Object.fromEntries(states.map((state) => [state, painted(320, 128)])) as Record<TagState, ReturnType<typeof painted>>;
    const look = project({ kind: "print", print: faces.blank.texture });
    const mesh = new Mesh(tagShape, look.material);
    mesh.applyMatrix4(new Matrix4().fromArray(matrix));
    rest(mesh, look);
    scene.add(mesh);
    return { faces, look, mesh };
  });

  const display = painted(1024, 716);
  const displayLook = project({ kind: "print", print: display.texture, glow: 1 });
  const displayMesh = new Mesh(keep(new PlaneGeometry(0.284, 0.198)), displayLook.material);
  displayMesh.applyMatrix4(new Matrix4().fromArray(data.screen));
  rest(displayMesh, displayLook);
  scene.add(displayMesh);

  const pages = { blank: painted(760, 1048), APPROVED: painted(760, 1048), REJECTED: painted(760, 1048) };
  const paperLook = project({ kind: "paper", print: pages.blank.texture });
  paperLook.material.side = DoubleSide;
  paperLook.material.uniforms.slot.value = SLOT_Z;
  const paper = place("paper", paperLook);
  paper.frustumCulled = false;
  rest(paper, paperLook);
  const paperZ = paper.position.z;

  // The pictures hold the shadow of the resting stamp only. This one follows it.
  const shade = painted(128, 128);
  const shadeMaterial = keep(new MeshBasicMaterial({ map: shade.texture, transparent: true, depthWrite: false, toneMapped: false }));
  const shadow = new Mesh(keep(new PlaneGeometry(0.15, 0.1)), shadeMaterial);
  shadow.rotation.set(-Math.PI / 2, 0, 0.54);
  shadow.renderOrder = 1;
  scene.add(shadow);

  // The paper has one too, as long as the part that is out of the printer.
  const paperShade = painted(128, 128);
  const paperShadeMaterial = keep(new MeshBasicMaterial({ map: paperShade.texture, transparent: true, depthWrite: false, toneMapped: false }));
  const paperShadow = new Mesh(keep(new PlaneGeometry(1, 1)), paperShadeMaterial);
  paperShadow.rotation.x = -Math.PI / 2;
  paperShadeMaterial.opacity = 0.42;
  scene.add(paperShadow);

  // ---------- pictures and their depth ----------

  const camera = new PerspectiveCamera();
  camera.matrixAutoUpdate = false;
  const aim = ({ p, q }: { p: Vector3; q: Quaternion }) => {
    camera.matrix.compose(p, q, new Vector3(1, 1, 1));
    camera.updateMatrixWorld(true);
  };
  const poses = Object.fromEntries(Object.entries(data.poses).map(([name, pose]) => [
    name, { ...pose, p: new Vector3(...pose.p), q: new Quaternion(...pose.q) },
  ])) as Record<Pose, Omit<PoseData, "p" | "q"> & { p: Vector3; q: Quaternion }>;

  const shades = [shadow, paperShadow];
  const loose = [props, displayMesh, ...tags.map((tag) => tag.mesh)];
  const plain = keep(new MeshBasicMaterial({ colorWrite: false }));
  const createShot = (name: Picture) => {
    // Only the depth is used, so the color takes one byte per pixel.
    const target = keep(new WebGLRenderTarget(DEPTH_SIZE, Math.round(DEPTH_SIZE / 1.6), { format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter }));
    target.depthTexture = new DepthTexture(target.width, target.height, UnsignedIntType);
    return { picture: pictures[name], depth: target.depthTexture, matrix: new Matrix4(), target };
  };
  const shots = Object.fromEntries(PICTURES.map((name) => [name, createShot(name)])) as Record<Picture, ReturnType<typeof createShot>>;
  const createPlate = (name: Picture): Plate => ({ ...shots[name], behind: shots[`${poseOf(name)}_behind`] });
  const plates = Object.fromEntries(PICTURES.map((name) => [name, createPlate(name)])) as Record<Picture, Plate>;
  const measure = (name: Picture) => {
    const { target, matrix } = shots[name];
    const pose = poses[poseOf(name)];
    aim(pose);
    camera.projectionMatrix.makePerspective(
      pose.x[0] * NEAR, pose.x[1] * NEAR, pose.y[1] * NEAR, pose.y[0] * NEAR, NEAR, FAR, camera.coordinateSystem,
    );
    // Everything where it was in the picture.
    const isBehind = name.endsWith("_behind");
    for (const thing of loose) thing.visible = !isBehind;
    stamp.visible = !isBehind && name !== "order_bare";
    stamp.position.copy(pad);
    for (const shade of shades) shade.visible = false;
    paper.visible = name === "order_paper";
    paper.position.z = paperZ;
    for (const item of items) {
      item.mesh.visible = !isBehind && (name === "wide_after" || item.isStocked);
      item.mesh.position.y = item.restingY;
    }
    scene.overrideMaterial = plain;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    stamp.visible = true;
    for (const thing of loose) thing.visible = true;
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  };
  for (const [i, name] of PICTURES.entries()) {
    measure(name);
    onProgress((i + 1) / PICTURES.length);
    await breathe();
  }
  paperLook.use(plates.order_paper, plates.order_paper, 0);
  for (const look of [roomLook, propsLook, stampLook, displayLook, paperLook, ...tags.map((tag) => tag.look), ...items.map((item) => item.look)]) look.fallBackTo(plates.shelf, plates.wide);
  for (const item of items) if (!item.isStocked) item.look.use(plates.wide_after, plates.wide_after, 0);

  tags.forEach(({ faces }, row) => states.forEach((state) => paintTag(faces[state].canvas, row, state)));
  paintPaper(pages.blank.canvas, null);
  paintPaper(pages.APPROVED.canvas, "APPROVED");
  paintPaper(pages.REJECTED.canvas, "REJECTED");
  paintShade(shade.canvas);
  paintEdgeShade(paperShade.canvas);
  paintScreen(display.canvas, { state: "idle", amount: 0 }, assets.brew);
  let paintedScreen = "";
  // Send everything to the graphics card now, not when it first appears.
  for (const texture of [...paintings, ...Object.values(pictures), assets.room, assets.stock]) {
    renderer.initTexture(texture);
    await breathe();
  }
  await renderer.compileAsync(scene, camera);

  // ---------- camera ----------

  let width = 1;
  let height = 1;
  let covered = { right: 0, bottom: 0 };

  /** The part of a picture that fits this window, with what matters in the middle of the free space. */
  const frame = (name: Pose) => {
    const pose = poses[name];
    const keep = KEEP[name] ?? 0;
    const scale = Math.min((pose.y[1] - pose.y[0]) / SPARE / height, (pose.x[1] - pose.x[0]) / SPARE / width);
    const w = scale * width;
    const h = scale * height;
    const left = clamp((-(width - covered.right) / 2) * scale, pose.x[0] + MARGIN, pose.x[1] - MARGIN - w);
    const middle = ((height - covered.bottom) / 2) * scale;
    const top = clamp(Math.max(middle, keep * (pose.y[1] - pose.y[0])), pose.y[0] + MARGIN + h, pose.y[1] - MARGIN);
    return { left, w, top, h };
  };

  const eye = { p: new Vector3(), q: new Quaternion() };
  const side = new Vector3();
  const placeCamera = (from: Pose, to: Pose, t: number, pointer: { x: number; y: number }) => {
    const a = poses[from];
    const b = poses[to];
    eye.p.lerpVectors(a.p, b.p, t);
    eye.q.slerpQuaternions(a.q, b.q, t);
    // Moving the head shows that this is a room and not a photo.
    eye.p.add(side.set(pointer.x, -pointer.y * 0.6, 0).multiplyScalar(0.016 * mix(REACH[from], REACH[to], t)).applyQuaternion(eye.q));
    aim(eye);
    const fa = frame(from);
    const fb = frame(to);
    const left = mix(fa.left, fb.left, t);
    const top = mix(fa.top, fb.top, t);
    const right = left + mix(fa.w, fb.w, t);
    const bottom = top - mix(fa.h, fb.h, t);
    camera.projectionMatrix.makePerspective(left * NEAR, right * NEAR, top * NEAR, bottom * NEAR, NEAR, FAR, camera.coordinateSystem);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };

  const onScreen = new Vector3();

  return {
    resize(nextWidth, nextHeight, nextCovered = covered) {
      width = Math.max(1, nextWidth);
      height = Math.max(1, nextHeight);
      covered = nextCovered;
      renderer.setSize(width, height, false);
    },

    render(view, { pointer = { x: 0, y: 0 }, isCalm = false } = {}) {
      const { from, to, progress } = flightAt(view);
      const t = isCalm ? Math.round(progress) : progress;
      // Change pictures in the middle of a flight, when nothing stands still long enough to compare.
      const blend = clamp((t - 0.25) / 0.5, 0, 1);
      const a = plates[from];
      const b = plates[to];
      const isBack = view.decision === "approved" && to === "wide";
      const restocked = restockedAt(view);
      const isMixing = isBack && restocked > 0 && blend === 1;
      const shopLooks = [roomLook, propsLook, stampLook, displayLook, ...tags.map((tag) => tag.look)];
      for (const look of shopLooks) {
        if (isMixing) look.use(plates.wide, plates.wide_after, restocked);
        else look.use(a, b, blend);
      }
      // Nobody is flying while the stamp is up, so the second picture is free to show its empty pad.
      const { across, height: up, hasMark } = stampAt(view);
      const over = isCalm ? 0 : across;
      if (from === "order" && t === 0) {
        // The ink pad is one of the props, the counter it stands on is the room.
        for (const look of [roomLook, propsLook]) look.use(plates.order, plates.order_bare, clamp((over + up * 8) * 6, 0, 1));
      }

      for (const item of items) {
        const { isThere, lift } = itemAt(item.row, item.spot, view);
        item.mesh.visible = isThere;
        item.mesh.position.y = item.restingY + (isCalm ? 0 : lift);
        if (!item.isStocked) continue;
        if (isMixing) item.look.use(plates.wide, plates.wide_after, restocked);
        else item.look.use(a, b, blend);
      }

      for (let row = 0; row < ROWS; row += 1) {
        const { faces, look } = tags[row];
        look.material.uniforms.print.value = faces[tagAt(row, view)].texture;
      }

      const screen = screenAt(view);
      const key = `${screen.state}${Math.round(screen.amount * 100)}`;
      if (key !== paintedScreen) {
        paintedScreen = key;
        paintScreen(display.canvas, screen, assets.brew);
        display.texture.needsUpdate = true;
      }

      const out = isCalm ? Math.round(paperAt(view)) : paperAt(view);
      paper.visible = out > 0;
      paper.position.z = paperZ - (1 - out) * data.paper.h;
      const long = out * data.paper.h + EDGE;
      paperShadow.visible = paper.visible;
      paperShadow.scale.set(data.paper.w + 2 * EDGE, long, 1);
      paperShadow.position.set(paper.position.x - 0.002, paper.position.y - 0.0006, SLOT_Z + long / 2);

      paperLook.material.uniforms.print.value = (hasMark ? pages[view.decision === "approved" ? "APPROVED" : "REJECTED"] : pages.blank).texture;
      stamp.position.set(
        mix(pad.x, paper.position.x + MARK.x, over),
        mix(pad.y, paper.position.y + 0.0015, over) + (isCalm ? 0 : up),
        mix(pad.z, paperZ + MARK.z, over),
      );
      shadow.visible = over > 0.02;
      // The sun is low and on the left: the higher the stamp, the farther away its shadow.
      shadow.position.set(stamp.position.x + 0.035 + up * 2.4, paper.position.y + 0.0012, stamp.position.z - 0.02 - up * 1.4);
      shadow.scale.set(1.5 + up * 4, 1 + up * 4, 1);
      shadeMaterial.opacity = Math.min(1, over * 1.6) * (0.62 - up * 3.4);

      placeCamera(from, to, t, pointer);
      renderer.render(scene, camera);
    },

    stampOnScreen() {
      onScreen.copy(stamp.position).setY(stamp.position.y + 0.05).project(camera);
      return { x: ((onScreen.x + 1) / 2) * width, y: ((1 - onScreen.y) / 2) * height, radius: height * 0.12 };
    },

    restore: () => PICTURES.forEach(measure),
    dispose: () => disposables.forEach((thing) => thing.dispose()),
  };
}
