// Insert > 3D Models: renders a snapshot picture of an STL, OBJ, PLY, GLB or glTF file with three.js.
export const MODEL_EXTS = ['stl', 'obj', 'ply', 'glb', 'gltf'] as const;
export type ModelAngle = 'Front' | 'Isometric' | 'Side' | 'Top';
export const ANGLES: ModelAngle[] = ['Isometric', 'Front', 'Side', 'Top'];
export const MAX_MODEL_BYTES = 40 * 1024 * 1024;
export const modelExt = (name: string) => { const e = name.toLowerCase().split('.').pop() ?? ''; return (MODEL_EXTS as readonly string[]).includes(e) ? e : ''; };
/** Direction from the model to the camera (y up). */
export function cameraDirection(angle: ModelAngle): [number, number, number] {
  switch (angle) { case 'Front': return [0, 0.15, 1]; case 'Side': return [1, 0.15, 0]; case 'Top': return [0, 1, 0.001]; default: return [0.8, 0.6, 1]; }
}
/** Distance at which a sphere of `radius` fills the view, for a vertical field of view in degrees and the aspect ratio. */
export function fitDistance(radius: number, fovDeg: number, aspect: number): number {
  const v = (fovDeg * Math.PI) / 180, h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  return (radius / Math.sin(Math.min(v, h) / 2)) * 1.05;
}
export async function modelSnapshot(file: File, opts: { width?: number; height?: number; angle?: ModelAngle; background?: string | null } = {}): Promise<string> {
  const ext = modelExt(file.name);
  if (!ext) throw new Error('Choose an STL, OBJ, PLY, GLB or glTF file.');
  if (file.size > MAX_MODEL_BYTES) throw new Error('That model is larger than 40 MB.');
  const W = Math.min(2000, Math.max(200, opts.width ?? 900)), H = Math.min(2000, Math.max(200, opts.height ?? 675));
  const THREE = await import('three'), buf = await file.arrayBuffer();
  const material = () => new THREE.MeshStandardMaterial({ color: 0x9db4cf, roughness: 0.55, metalness: 0.1 });
  let object: import('three').Object3D;
  if (ext === 'stl') object = new THREE.Mesh((new (await import('three/addons/loaders/STLLoader.js')).STLLoader()).parse(buf), material());
  else if (ext === 'ply') object = new THREE.Mesh((new (await import('three/addons/loaders/PLYLoader.js')).PLYLoader()).parse(buf), material());
  else if (ext === 'obj') { object = new (await import('three/addons/loaders/OBJLoader.js')).OBJLoader().parse(new TextDecoder().decode(buf)); object.traverse((o) => { const m = o as import('three').Mesh; if (m.isMesh && !m.material) m.material = material(); }); }
  else object = (await new (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader().parseAsync(ext === 'gltf' ? new TextDecoder().decode(buf) : buf, '')).scene;
  object.traverse((o) => { const m = o as import('three').Mesh; if (m.isMesh && m.geometry && !m.geometry.getAttribute('normal')) m.geometry.computeVertexNormals(); });
  const scene = new THREE.Scene(); scene.add(object);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 5, 4); scene.add(sun);
  const box = new THREE.Box3().setFromObject(object), sphere = box.getBoundingSphere(new THREE.Sphere());
  if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) throw new Error('That file has no visible shape.');
  const camera = new THREE.PerspectiveCamera(35, W / H, sphere.radius / 100, sphere.radius * 100), d = cameraDirection(opts.angle ?? 'Isometric'), n = Math.hypot(...d), dist = fitDistance(sphere.radius, 35, W / H);
  camera.position.set(sphere.center.x + (d[0] / n) * dist, sphere.center.y + (d[1] / n) * dist, sphere.center.z + (d[2] / n) * dist); camera.lookAt(sphere.center);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.setClearColor(opts.background ? new THREE.Color(opts.background) : 0x000000, opts.background ? 1 : 0); renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  } finally { renderer.dispose(); }
}
