import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  ActiveTransition,
  BuilderTool,
  MoleculeData,
  QualityPreset,
  QuantumState,
  RenderStyle,
  RoomParticipant,
} from '../types';
import { ELEMENTS } from '../quantum/elements';
import { orbitalLabel, sampleOrbitalCloud, wavelengthToHex } from '../quantum/wavefunctions';

export interface VisionCameraInput {
  yawVel: number;
  pitchVel: number;
  zoomVel: number;
  active: boolean;
}

export interface CameraPresetCommand {
  id: number;
  preset: 'iso' | 'front' | 'top' | 'side' | 'reset';
}

export interface AirTapCommand {
  id: number;
  x: number; // Normalized [0..1]
  y: number; // Normalized [0..1]
}

export type CinematicRenderStyle = RenderStyle | 'crystal';

interface QuantumViewport3DProps {
  molecule: MoleculeData;
  quantumState: QuantumState;
  activeTransition: ActiveTransition | null;
  renderStyle: CinematicRenderStyle;
  quality: QualityPreset;
  showOrbitalCloud: boolean;
  showMolecule: boolean;
  showLabels: boolean;
  showGrid: boolean;
  thermalVibration: boolean;
  autoRotate: boolean;
  isPlaying: boolean;
  selectedAtomId: string | null;
  bondSourceAtomId: string | null;
  activeTool: BuilderTool;
  participants: RoomParticipant[];
  myId: string;
  cameraCommand: CameraPresetCommand | null;
  airTapCommand?: AirTapCommand | null;
  atomColorScheme?: 'cpk' | 'electronegativity' | 'mass';
  screenshotRequestId?: number;
  ultra4kSnapshotId?: number;
  onFpsUpdate?: (fps: number) => void;
  onAirTapResult?: (atomId: string | null) => void;
  visionInputRef: React.MutableRefObject<VisionCameraInput>;
  onAtomClick: (atomId: string) => void;
  onCanvasPlaneClick: (pos: { x: number; y: number; z: number }) => void;
  onContextLoss?: () => void;
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _vPerp = new THREE.Vector3();
const _vOffset = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();

// Futuristic obsidian-tinted elemental palette with vivid optical clarity
const FUTURISTIC_ELEMENT_COLORS: Record<string, string> = {
  H: '#E8F4FF',
  He: '#C4B5FD',
  Be: '#A3E635',
  B: '#F472B6',
  C: '#1E293B',
  N: '#3B82F6',
  O: '#F43F5E',
  F: '#34D399',
  Na: '#A78BFA',
  Si: '#94A3B8',
  P: '#FB923C',
  S: '#FACC15',
  Cl: '#10B981',
  Br: '#EA580C',
  I: '#A855F7',
  Xe: '#38BDF8',
};

const FRESNEL_TINTS: Record<string, string> = {
  H: '#7DD3FC',
  He: '#DDD6FE',
  Be: '#BEF264',
  B: '#F9A8D4',
  C: '#38BDF8',
  N: '#60A5FA',
  O: '#FB7185',
  F: '#6EE7B7',
  Na: '#C4B5FD',
  Si: '#CBD5E1',
  P: '#FDBA74',
  S: '#FDE047',
  Cl: '#34D399',
  Br: '#FB923C',
  I: '#C084FC',
  Xe: '#67E8F9',
};

function getAtomDisplayColor(
  element: keyof typeof ELEMENTS,
  scheme: 'cpk' | 'electronegativity' | 'mass',
): string {
  const spec = ELEMENTS[element];
  if (scheme === 'cpk') return FUTURISTIC_ELEMENT_COLORS[element] || spec.color;
  if (scheme === 'electronegativity') {
    if (spec.electronegativity <= 0) return '#64748B';
    const t = Math.max(0, Math.min(1, (spec.electronegativity - 0.9) / 3.1));
    if (t < 0.33) return new THREE.Color('#22D3EE').lerp(new THREE.Color('#10B981'), t / 0.33).getStyle();
    if (t < 0.66) return new THREE.Color('#10B981').lerp(new THREE.Color('#F59E0B'), (t - 0.33) / 0.33).getStyle();
    return new THREE.Color('#F59E0B').lerp(new THREE.Color('#F43F5E'), (t - 0.66) / 0.34).getStyle();
  }
  const mt = Math.max(0, Math.min(1, (spec.atomicMass - 1) / 35));
  return new THREE.Color('#38BDF8').lerp(new THREE.Color('#C084FC'), mt).getStyle();
}

// Crisp volumetric Fresnel shell shader giving atoms luminous optical edge clarity
const FRESNEL_VERTEX_SHADER = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRESNEL_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float ndv = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
    float rim = pow(1.0 - ndv, 2.8);
    gl_FragColor = vec4(uColor * (1.2 + rim * 0.6), rim * uIntensity);
  }
`;

// Volumetric studio backdrop dome gradient
const BACKDROP_VERTEX_SHADER = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BACKDROP_FRAGMENT_SHADER = `
  varying vec3 vWorldPos;
  void main() {
    vec3 dir = normalize(vWorldPos);
    float y = dir.y * 0.5 + 0.5;
    vec3 zenith = vec3(0.008, 0.014, 0.032);
    vec3 horizon = vec3(0.022, 0.052, 0.098);
    vec3 nadir = vec3(0.006, 0.010, 0.022);
    vec3 col = y > 0.45
      ? mix(horizon, zenith, smoothstep(0.45, 0.92, y))
      : mix(nadir, horizon, smoothstep(0.05, 0.45, y));
    // Subtle cyan optical glow near center horizon
    float halo = exp(-pow(abs(dir.y - 0.04) * 3.8, 2.0)) * 0.035;
    col += vec3(0.08, 0.42, 0.62) * halo;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const ORBITAL_VERTEX_SHADER = `
  attribute float aSign;
  attribute float aDensity;
  uniform float uSize;
  uniform float uTime;
  uniform float uMorph;
  uniform vec3 uPosColor;
  uniform vec3 uNegColor;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float r = length(p);
    float wave = sin(r * 3.6 - uTime * 2.8) * (0.014 + uMorph * 0.085);
    if (r > 0.001) {
      p += normalize(p) * wave;
    }

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float dist = max(1.0, -mvPos.z);
    gl_PointSize = clamp(uSize * (0.72 + aDensity * 0.9) * (7.8 / dist), 1.5, 16.0);

    vec3 baseCol = aSign >= 0.0 ? uPosColor : uNegColor;
    vColor = mix(baseCol, vec3(0.95, 0.99, 1.0), uMorph * 0.3 + aDensity * 0.16);
    vAlpha = clamp((0.2 + aDensity * 0.58) * (0.88 + 0.12 * sin(uTime * 1.8 + r * 2.1)), 0.08, 0.85);
  }
`;

const ORBITAL_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 15.0);
    float rim = smoothstep(0.5, 0.14, d);
    gl_FragColor = vec4(vColor * (0.95 + core * 0.55), vAlpha * rim);
  }
`;

function createMinimalStageTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 8, c, c, c);
  grad.addColorStop(0, 'rgba(34, 211, 238, 0.16)');
  grad.addColorStop(0.28, 'rgba(56, 189, 248, 0.06)');
  grad.addColorStop(0.68, 'rgba(15, 23, 42, 0.03)');
  grad.addColorStop(1, 'rgba(3, 5, 9, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Ultra-fine concentric precision measurement rings
  [120, 240, 360, 470].forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 1 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = idx === 1 ? 1.5 : 1;
    ctx.stroke();
  });

  // Subtle cross ticks at cardinal axes
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 105, c + Math.sin(a) * 105);
    ctx.lineTo(c + Math.cos(a) * 475, c + Math.sin(a) * 475);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectTree(group: THREE.Object3D) {
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && mesh.userData.disposeGeo !== false) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if (m.userData?.disposeMat !== false) m.dispose();
      });
    } else if (mat && (mat as THREE.Material & { userData?: { disposeMat?: boolean } }).userData?.disposeMat !== false) {
      mat.dispose();
    }
  });
}

const QUALITY_COUNTS: Record<QualityPreset, number> = {
  low: 2000,
  balanced: 5000,
  high: 9600,
};

// Detect planar 6-membered carbon aromatic ring (e.g. Benzene) for subtle holographic π-ring
function detectAromaticRingCenters(mol: MoleculeData): Array<{ center: THREE.Vector3; normal: THREE.Vector3; radius: number }> {
  const carbons = mol.atoms.filter((a) => a.element === 'C');
  if (carbons.length < 6) return [];
  const adj = new Map<string, Set<string>>();
  for (const b of mol.bonds) {
    const a1 = mol.atoms.find((a) => a.id === b.sourceId);
    const a2 = mol.atoms.find((a) => a.id === b.targetId);
    if (a1?.element === 'C' && a2?.element === 'C') {
      if (!adj.has(a1.id)) adj.set(a1.id, new Set());
      if (!adj.has(a2.id)) adj.set(a2.id, new Set());
      adj.get(a1.id)!.add(a2.id);
      adj.get(a2.id)!.add(a1.id);
    }
  }
  const c6 = carbons.filter((c) => (adj.get(c.id)?.size || 0) >= 2);
  if (c6.length !== 6) return [];
  const center = new THREE.Vector3();
  c6.forEach((c) => center.add(new THREE.Vector3(c.x, c.y, c.z)));
  center.divideScalar(6);
  const v1 = new THREE.Vector3(c6[0].x, c6[0].y, c6[0].z).sub(center);
  const v2 = new THREE.Vector3(c6[1].x, c6[1].y, c6[1].z).sub(center);
  const normal = new THREE.Vector3().crossVectors(v1, v2).normalize();
  if (normal.lengthSq() < 0.01) return [];
  const radius = v1.length() * 0.72;
  return [{ center, normal, radius }];
}

function computeMoleculeRadius(mol: MoleculeData): number {
  let maxR = 1.2;
  for (const a of mol.atoms) {
    const r = Math.hypot(a.x, a.y, a.z);
    if (r > maxR) maxR = r;
  }
  return maxR;
}

export const QuantumViewport3D: React.FC<QuantumViewport3DProps> = (props) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [hoveredAtomLabel, setHoveredAtomLabel] = useState<string | null>(null);

  const propsRef = useRef(props);
  propsRef.current = props;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const moleculeGroupRef = useRef<THREE.Group | null>(null);
  const labelsRef = useRef<Array<{ atomId: string; element: string; x: number; y: number; z: number }>>([]);
  const projectedLabelsContainerRef = useRef<HTMLDivElement | null>(null);
  const orbitalPointsRef = useRef<THREE.Points | null>(null);
  const orbitalGeoRef = useRef<THREE.BufferGeometry | null>(null);
  const orbitalMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const dustPointsRef = useRef<THREE.Points | null>(null);
  const gridRef = useRef<THREE.Mesh | null>(null);
  const photonWaveRef = useRef<THREE.Mesh | null>(null);
  const photonCoreRef = useRef<THREE.Mesh | null>(null);
  const shockRingRef = useRef<THREE.Mesh | null>(null);
  const shockStartRef = useRef<number>(0);
  const atomMeshesRef = useRef<Array<{ mesh: THREE.Mesh; atomId: string; basePos: THREE.Vector3 }>>([]);
  const cloudTargetsRef = useRef<{
    fromPos: Float32Array;
    fromSign: Float32Array;
    fromDen: Float32Array;
    toPos: Float32Array;
    toSign: Float32Array;
    toDen: Float32Array;
    curPos: Float32Array;
    count: number;
  } | null>(null);
  const transitionCacheIdRef = useRef<string | null>(null);
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const lastFramedMolIdRef = useRef<string | null>(null);
  const sharedGeosRef = useRef<{
    sphereUltra: THREE.SphereGeometry;
    sphereCore: THREE.SphereGeometry;
    sphereLow: THREE.SphereGeometry;
    ring: THREE.TorusGeometry;
    collar: THREE.TorusGeometry;
    cylinder: THREE.CylinderGeometry;
  } | null>(null);

  // Initialize high-definition WebGL2 studio scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    // Ultra-crisp retina / 4K pixel ratio on GPU, capped at 1.0 on software GL
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const initW = container.clientWidth || 1280;
    const initH = container.clientHeight || 720;
    renderer.setSize(initW, initH);
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
      propsRef.current.onContextLoss?.();
    };
    const onRestored = () => setWebglFallback(false);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#030509');
    scene.fog = new THREE.FogExp2('#030509', 0.028);
    sceneRef.current = scene;
    rendererRef.current = renderer;

    // Deep atmospheric gradient dome
    const domeGeo = new THREE.SphereGeometry(55, 32, 24);
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
    });
    scene.add(new THREE.Mesh(domeGeo, domeMat));

    // Studio environment PBR reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.03).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, initW / Math.max(1, initH), 0.1, 140);
    camera.position.set(4.5, 2.6, 5.8);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.minDistance = 1.65;
    controls.maxDistance = 24.0;
    controls.maxPolarAngle = Math.PI * 0.96;
    controls.target.set(0, 0, 0);
    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    // Subtle cinematic post-processing bloom on hardware GPUs
    let composer: EffectComposer | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
      composer.setSize(initW, initH);
      composer.addPass(new RenderPass(scene, camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(initW, initH),
        0.34, // crisp subtle glow without blurring geometry
        0.52,
        0.78,
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      composerRef.current = composer;
    }

    // Cinematic 4-point laboratory lighting rig
    const hemi = new THREE.HemisphereLight('#B8DCFF', '#080E1C', 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF5E8', 2.8);
    keyLight.position.set(6, 9, 7);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimCyan = new THREE.DirectionalLight('#22D3EE', 1.65);
    rimCyan.position.set(-7, 4, -6);
    scene.add(rimCyan);

    const kickerViolet = new THREE.DirectionalLight('#8B5CF6', 0.95);
    kickerViolet.position.set(3, -5, -8);
    scene.add(kickerViolet);

    // Precision minimalist concentric calibration disc
    const plateTex = createMinimalStageTexture();
    plateTex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const plateGeo = new THREE.PlaneGeometry(10.8, 10.8);
    const plateMat = new THREE.MeshBasicMaterial({
      map: plateTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = -2.45;
    plate.renderOrder = -1;
    scene.add(plate);
    gridRef.current = plate;

    // Subtle floating volumetric dust motes for depth parallax
    const moteCount = 160;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const r = 4.2 + Math.random() * 14;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      motePositions[i * 3] = r * Math.sin(ph) * Math.cos(th);
      motePositions[i * 3 + 1] = r * Math.cos(ph) * 0.7;
      motePositions[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#67E8F9',
      size: 0.045,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dustPoints = new THREE.Points(moteGeo, moteMat);
    scene.add(dustPoints);
    dustPointsRef.current = dustPoints;

    // High-resolution shared reusable geometries
    sharedGeosRef.current = {
      sphereUltra: new THREE.SphereGeometry(1, isSoftwareGl ? 28 : 48, isSoftwareGl ? 20 : 36),
      sphereCore: new THREE.SphereGeometry(0.36, 20, 14),
      sphereLow: new THREE.SphereGeometry(1, 20, 16),
      ring: new THREE.TorusGeometry(1.38, 0.032, 16, 64),
      collar: new THREE.TorusGeometry(1.0, 0.14, 10, 28),
      cylinder: new THREE.CylinderGeometry(1, 1, 1, isSoftwareGl ? 16 : 28, 1),
    };

    const molGroup = new THREE.Group();
    scene.add(molGroup);
    moleculeGroupRef.current = molGroup;

    // Selection shockwave ring (pulses outward on mouse click or Left-hand air tap)
    const shockGeo = new THREE.RingGeometry(0.45, 0.56, 48);
    const shockMat = new THREE.MeshBasicMaterial({
      color: '#22D3EE',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shockMesh = new THREE.Mesh(shockGeo, shockMat);
    shockMesh.visible = false;
    scene.add(shockMesh);
    shockRingRef.current = shockMesh;

    // Quantum orbital cloud points (cyan + electric violet lobes)
    const orbitalGeo = new THREE.BufferGeometry();
    const orbitalMat = new THREE.ShaderMaterial({
      uniforms: {
        uSize: { value: isSoftwareGl ? 15.0 : 12.0 },
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPosColor: { value: new THREE.Color('#22D3EE') },
        uNegColor: { value: new THREE.Color('#A78BFA') },
      },
      vertexShader: ORBITAL_VERTEX_SHADER,
      fragmentShader: ORBITAL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const orbitalPoints = new THREE.Points(orbitalGeo, orbitalMat);
    orbitalPoints.frustumCulled = false;
    orbitalPoints.renderOrder = 4;
    scene.add(orbitalPoints);
    orbitalGeoRef.current = orbitalGeo;
    orbitalMatRef.current = orbitalMat;
    orbitalPointsRef.current = orbitalPoints;

    // Photon wavepacket transition shell
    const waveGeo = new THREE.SphereGeometry(1, 36, 24);
    const waveMat = new THREE.MeshBasicMaterial({
      color: '#22D3EE',
      transparent: true,
      opacity: 0,
      wireframe: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const waveMesh = new THREE.Mesh(waveGeo, waveMat);
    waveMesh.visible = false;
    scene.add(waveMesh);
    photonWaveRef.current = waveMesh;

    const coreGeo = new THREE.SphereGeometry(0.18, 24, 18);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.visible = false;
    scene.add(coreMesh);
    photonCoreRef.current = coreMesh;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster for pointer interaction & Left-hand air tap
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const updatePointer = (evt: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (evt: PointerEvent) => {
      pointerDownPos = { x: evt.clientX, y: evt.clientY };
    };

    const onPointerMove = (evt: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      updatePointer(evt);
      raycaster.setFromCamera(pointer, camera);
      const targets = atomMeshesRef.current.map((a) => a.mesh);
      if (targets.length === 0) return;
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.atomId as string;
        renderer.domElement.style.cursor = 'pointer';
        const atom = propsRef.current.molecule.atoms.find((a) => a.id === hitId);
        if (atom) {
          setHoveredAtomLabel(`${atom.id} · ${ELEMENTS[atom.element].name}`);
        }
      } else {
        renderer.domElement.style.cursor = propsRef.current.activeTool === 'add-atom' ? 'crosshair' : 'grab';
        setHoveredAtomLabel(null);
      }
    };

    const onPointerUp = (evt: PointerEvent) => {
      const dist = Math.hypot(evt.clientX - pointerDownPos.x, evt.clientY - pointerDownPos.y);
      if (dist > 6) return;
      updatePointer(evt);
      raycaster.setFromCamera(pointer, camera);
      const targets = atomMeshesRef.current.map((a) => a.mesh);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const atomId = hits[0].object.userData.atomId as string;
        if (atomId) {
          const hitMesh = hits[0].object as THREE.Mesh;
          shockMesh.position.copy(hitMesh.position);
          shockStartRef.current = performance.now();
          shockMesh.visible = true;
          propsRef.current.onAtomClick(atomId);
        }
        return;
      }
      if (propsRef.current.activeTool === 'add-atom') {
        const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
        camera.getWorldDirection(_vDir);
        zPlane.setFromNormalAndCoplanarPoint(_vDir.clone().negate(), controls.target);
        if (raycaster.ray.intersectPlane(zPlane, _vA)) {
          propsRef.current.onCanvasPlaneClick({
            x: Number(_vA.x.toFixed(3)),
            y: Number(_vA.y.toFixed(3)),
            z: Number(_vA.z.toFixed(3)),
          });
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (composer) {
          composer.setSize(w, h);
        }
      }
    });
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let simTime = 0;
    let lastPresetId = -1;
    let lastAirTapId = -1;
    let fpsFrames = 0;
    let fpsLastSample = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const p = propsRef.current;
      if (p.isPlaying) {
        simTime += dt;
      }

      // Process Left-hand air tap 3D raycast selection!
      if (p.airTapCommand && p.airTapCommand.id !== lastAirTapId) {
        lastAirTapId = p.airTapCommand.id;
        pointer.x = p.airTapCommand.x * 2 - 1;
        pointer.y = -(p.airTapCommand.y * 2 - 1);
        raycaster.setFromCamera(pointer, camera);
        const targets = atomMeshesRef.current.map((a) => a.mesh);
        const hits = raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          const atomId = hits[0].object.userData.atomId as string;
          shockMesh.position.copy((hits[0].object as THREE.Mesh).position);
          shockStartRef.current = now;
          shockMesh.visible = true;
          p.onAtomClick(atomId);
          p.onAirTapResult?.(atomId);
        } else {
          // Generous proximity snap so air taps reliably pick the closest visible atom under the finger
          let closestId: string | null = null;
          let closestDist = 0.22; // normalized screen radius
          let closestPos: THREE.Vector3 | null = null;
          for (const entry of atomMeshesRef.current) {
            _vA.copy(entry.mesh.position).project(camera);
            if (_vA.z < -1 || _vA.z > 1) continue;
            const d = Math.hypot(_vA.x - pointer.x, _vA.y - pointer.y);
            if (d < closestDist) {
              closestDist = d;
              closestId = entry.atomId;
              closestPos = entry.mesh.position;
            }
          }
          if (closestId && closestPos) {
            shockMesh.position.copy(closestPos);
            shockStartRef.current = now;
            shockMesh.visible = true;
            p.onAtomClick(closestId);
            p.onAirTapResult?.(closestId);
          } else {
            p.onAirTapResult?.(null);
          }
        }
      }

      // Animate selection shockwave ring
      if (shockMesh.visible) {
        const sElapsed = (now - shockStartRef.current) / 520;
        if (sElapsed >= 1) {
          shockMesh.visible = false;
        } else {
          shockMesh.lookAt(camera.position);
          const ease = 1 - Math.pow(1 - sElapsed, 3);
          shockMesh.scale.setScalar(0.55 + ease * 2.1);
          (shockMesh.material as THREE.MeshBasicMaterial).opacity = (1 - sElapsed) * 0.85;
        }
      }

      // Camera preset smooth damping scaled to active molecule bounding radius
      const molR = computeMoleculeRadius(p.molecule);
      const frameScale = Math.max(1.0, (molR * 2.55) / 7.77);
      if (p.cameraCommand && p.cameraCommand.id !== lastPresetId) {
        lastPresetId = p.cameraCommand.id;
        const target = new THREE.Vector3(0, 0, 0);
        let pos = new THREE.Vector3(4.5 * frameScale, 2.6 * frameScale, 5.8 * frameScale);
        if (p.cameraCommand.preset === 'front') pos = new THREE.Vector3(0, 0.2 * frameScale, 7.2 * frameScale);
        else if (p.cameraCommand.preset === 'top') pos = new THREE.Vector3(0, 7.8 * frameScale, 0.35 * frameScale);
        else if (p.cameraCommand.preset === 'side') pos = new THREE.Vector3(7.2 * frameScale, 0.4 * frameScale, 0.1 * frameScale);
        cameraGoalRef.current = { pos, target };
      } else if (p.molecule.id !== lastFramedMolIdRef.current) {
        const isFirst = lastFramedMolIdRef.current === null;
        lastFramedMolIdRef.current = p.molecule.id;
        if (!isFirst) {
          const target = new THREE.Vector3(0, 0, 0);
          const dir = camera.position.clone().sub(controls.target).normalize();
          if (dir.lengthSq() < 0.01) dir.set(4.5, 2.6, 5.8).normalize();
          cameraGoalRef.current = { pos: dir.multiplyScalar(7.77 * frameScale), target };
        }
      }

      if (cameraGoalRef.current) {
        const g = cameraGoalRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, g.pos.x, 6.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, g.pos.y, 6.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, g.pos.z, 6.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, g.target.x, 6.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, g.target.y, 6.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, g.target.z, 6.5, dt);
        if (camera.position.distanceTo(g.pos) < 0.04 && controls.target.distanceTo(g.target) < 0.02) {
          cameraGoalRef.current = null;
        }
      }

      // Apply live Dual-Hand Vision camera steering (Right hand pinch=zoom out, open=zoom in)
      const cv = p.visionInputRef.current;
      if (cv.active && (Math.abs(cv.yawVel) > 0.001 || Math.abs(cv.pitchVel) > 0.001 || Math.abs(cv.zoomVel) > 0.001)) {
        _vA.subVectors(camera.position, controls.target);
        const spherical = new THREE.Spherical().setFromVector3(_vA);
        spherical.theta -= cv.yawVel * dt * 2.1;
        spherical.phi = THREE.MathUtils.clamp(spherical.phi - cv.pitchVel * dt * 1.5, 0.18, Math.PI - 0.18);
        spherical.radius = THREE.MathUtils.clamp(spherical.radius + cv.zoomVel * dt * 5.2, 1.8, 19.0);
        _vA.setFromSpherical(spherical).add(controls.target);
        camera.position.copy(_vA);
      }

      controls.autoRotate = p.autoRotate && !isSoftwareGl && !cv.active;
      controls.autoRotateSpeed = 0.85;
      controls.update();

      // Subtle zero-point thermal molecular vibration
      const vibAmp = p.thermalVibration && p.isPlaying ? 0.028 : 0;
      for (let i = 0; i < atomMeshesRef.current.length; i++) {
        const entry = atomMeshesRef.current[i];
        if (vibAmp > 0) {
          const phase = i * 2.13;
          entry.mesh.position.set(
            entry.basePos.x + Math.sin(simTime * 8.4 + phase) * vibAmp,
            entry.basePos.y + Math.cos(simTime * 9.2 + phase * 1.3) * vibAmp,
            entry.basePos.z + Math.sin(simTime * 7.6 + phase * 0.7) * vibAmp,
          );
        } else {
          entry.mesh.position.copy(entry.basePos);
        }
      }

      // Gentle ambient dust drift
      if (dustPointsRef.current && p.isPlaying) {
        dustPointsRef.current.rotation.y += dt * 0.018;
      }

      // Orbital cloud & transition morphing
      const oMat = orbitalMatRef.current;
      const oGeo = orbitalGeoRef.current;
      const oPts = orbitalPointsRef.current;
      if (oMat && oGeo && oPts) {
        oPts.visible = p.showOrbitalCloud;
        oMat.uniforms.uTime.value = simTime;
        const ct = cloudTargetsRef.current;
        let morphIntensity = 0;
        const tr = p.activeTransition;

        if (tr && ct && oGeo.attributes.position) {
          const elapsed = Date.now() - tr.startedAt;
          const t = Math.max(0, Math.min(1, elapsed / tr.durationMs));
          const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          morphIntensity = Math.sin(t * Math.PI);

          if (elapsed < tr.durationMs + 80) {
            const posAttr = oGeo.attributes.position as THREE.BufferAttribute;
            const signAttr = oGeo.attributes.aSign as THREE.BufferAttribute;
            const denAttr = oGeo.attributes.aDensity as THREE.BufferAttribute;
            const arr = posAttr.array as Float32Array;
            const sArr = signAttr.array as Float32Array;
            const dArr = denAttr.array as Float32Array;
            for (let i = 0; i < ct.count; i++) {
              const k = i * 3;
              const swirl = morphIntensity * 0.25;
              const bx = ct.fromPos[k] + (ct.toPos[k] - ct.fromPos[k]) * ease;
              const by = ct.fromPos[k + 1] + (ct.toPos[k + 1] - ct.fromPos[k + 1]) * ease;
              const bz = ct.fromPos[k + 2] + (ct.toPos[k + 2] - ct.fromPos[k + 2]) * ease;
              const cosS = Math.cos(swirl * ((i % 7) - 3) * 0.14);
              const sinS = Math.sin(swirl * ((i % 7) - 3) * 0.14);
              arr[k] = bx * cosS - bz * sinS;
              arr[k + 1] = by;
              arr[k + 2] = bx * sinS + bz * cosS;
              sArr[i] = t < 0.5 ? ct.fromSign[i] : ct.toSign[i];
              dArr[i] = ct.fromDen[i] + (ct.toDen[i] - ct.fromDen[i]) * ease;
            }
            posAttr.needsUpdate = true;
            signAttr.needsUpdate = true;
            denAttr.needsUpdate = true;
          }

          if (photonWaveRef.current && photonCoreRef.current) {
            if (t > 0 && t < 1) {
              photonWaveRef.current.visible = true;
              photonCoreRef.current.visible = true;
              const hex = wavelengthToHex(tr.wavelengthNm);
              const wMat = photonWaveRef.current.material as THREE.MeshBasicMaterial;
              const cMat = photonCoreRef.current.material as THREE.MeshBasicMaterial;
              wMat.color.set(hex);
              cMat.color.set(hex);
              photonWaveRef.current.scale.setScalar(tr.isEmission ? 0.35 + t * 5.2 : 5.4 - t * 5.05);
              wMat.opacity = morphIntensity * 0.45;
              photonWaveRef.current.rotation.y = simTime * 1.3;
              photonWaveRef.current.rotation.x = simTime * 0.7;
              photonCoreRef.current.scale.setScalar(tr.isEmission ? 0.15 + morphIntensity * 0.48 : 0.15 + t * 0.38);
              cMat.opacity = morphIntensity * 0.85;
            } else {
              photonWaveRef.current.visible = false;
              photonCoreRef.current.visible = false;
            }
          }
        } else if (photonWaveRef.current && photonCoreRef.current) {
          photonWaveRef.current.visible = false;
          photonCoreRef.current.visible = false;
        }

        oMat.uniforms.uMorph.value = morphIntensity;
        if (p.isPlaying) {
          oPts.rotation.y += dt * 0.065;
        }
      }

      if (gridRef.current) {
        gridRef.current.visible = p.showGrid;
      }

      // Projected atom labels
      const labelContainer = projectedLabelsContainerRef.current;
      if (labelContainer) {
        if (!p.showLabels || !p.showMolecule) {
          labelContainer.style.display = 'none';
        } else {
          labelContainer.style.display = 'block';
          const cw = mountRef.current?.clientWidth || 1;
          const ch = mountRef.current?.clientHeight || 1;
          const nodes = labelContainer.children;
          for (let i = 0; i < nodes.length && i < labelsRef.current.length; i++) {
            const el = nodes[i] as HTMLDivElement;
            const info = labelsRef.current[i];
            _vA.set(info.x, info.y, info.z).project(camera);
            if (_vA.z < -1 || _vA.z > 1) {
              el.style.opacity = '0';
            } else {
              const sx = ((_vA.x + 1) / 2) * cw;
              const sy = ((-_vA.y + 1) / 2) * ch;
              el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -155%)`;
              el.style.opacity = '1';
            }
          }
        }
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      fpsFrames += 1;
      if (now - fpsLastSample >= 650) {
        const measuredFps = Math.round((fpsFrames * 1000) / Math.max(1, now - fpsLastSample));
        fpsFrames = 0;
        fpsLastSample = now;
        p.onFpsUpdate?.(measuredFps);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      controls.dispose();
      envTex.dispose();
      domeGeo.dispose();
      domeMat.dispose();
      plateGeo.dispose();
      plateMat.dispose();
      plateTex.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      shockGeo.dispose();
      shockMat.dispose();
      waveGeo.dispose();
      waveMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      orbitalGeo.dispose();
      orbitalMat.dispose();
      if (sharedGeosRef.current) {
        sharedGeosRef.current.sphereUltra.dispose();
        sharedGeosRef.current.sphereCore.dispose();
        sharedGeosRef.current.sphereLow.dispose();
        sharedGeosRef.current.ring.dispose();
        sharedGeosRef.current.collar.dispose();
        sharedGeosRef.current.cylinder.dispose();
      }
      disposeObjectTree(molGroup);
      composerRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      sceneRef.current = null;
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Standard snapshot capture
  useEffect(() => {
    if (!props.screenshotRequestId) return;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;
    try {
      if (composerRef.current) composerRef.current.render();
      else renderer.render(scene, camera);
      const a = document.createElement('a');
      a.href = renderer.domElement.toDataURL('image/png');
      const slug = props.molecule.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'molecule';
      a.download = `quantumverse-${slug}.png`;
      a.click();
    } catch {
      // Ignore screenshot error gracefully
    }
  }, [props.screenshotRequestId]);

  // True 4K Ultra-HD (3840x2160) offscreen snapshot export
  useEffect(() => {
    if (!props.ultra4kSnapshotId) return;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const container = mountRef.current;
    if (!renderer || !scene || !camera || !container) return;

    const prevW = container.clientWidth || 1280;
    const prevH = container.clientHeight || 720;
    const prevRatio = renderer.getPixelRatio();
    const prevAspect = camera.aspect;
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(3840, 2160, false);
      camera.aspect = 3840 / 2160;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const a = document.createElement('a');
      a.href = renderer.domElement.toDataURL('image/png');
      const slug = props.molecule.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'molecule';
      a.download = `quantumverse-${slug}-4k.png`;
      a.click();
    } catch {
      // Gracefully restore even if GPU refuses 4K buffer
    } finally {
      renderer.setPixelRatio(prevRatio);
      renderer.setSize(prevW, prevH, true);
      camera.aspect = prevAspect;
      camera.updateProjectionMatrix();
      if (composerRef.current) {
        composerRef.current.setSize(prevW, prevH);
      }
    }
  }, [props.ultra4kSnapshotId]);

  // Build futuristic multi-part PBR molecule assembly
  useEffect(() => {
    const group = moleculeGroupRef.current;
    const geos = sharedGeosRef.current;
    if (!group || !geos) return;

    disposeObjectTree(group);
    group.clear();
    atomMeshesRef.current = [];
    group.visible = props.showMolecule;

    if (!props.showMolecule) {
      labelsRef.current = [];
      return;
    }

    const atomMap = new Map(props.molecule.atoms.map((a) => [a.id, a]));
    const remoteSelections = new Map<string, string>();
    props.participants.forEach((pt) => {
      if (pt.id !== props.myId && pt.selectedAtomId) {
        remoteSelections.set(pt.selectedAtomId, pt.color);
      }
    });

    const colorScheme = props.atomColorScheme || 'cpk';
    const isCrystal = props.renderStyle === 'crystal';

    for (const atom of props.molecule.atoms) {
      const spec = ELEMENTS[atom.element];
      const radius =
        props.renderStyle === 'space-filling'
          ? spec.vdwRadius * 0.68
          : props.renderStyle === 'wireframe'
          ? spec.covalentRadius * 0.34
          : Math.max(0.24, spec.covalentRadius * 0.56);

      const isSelected = atom.id === props.selectedAtomId;
      const isBondSrc = atom.id === props.bondSourceAtomId;
      const remoteColor = remoteSelections.get(atom.id);
      const displayColor = getAtomDisplayColor(atom.element, colorScheme);
      const rimTint = FRESNEL_TINTS[atom.element] || '#38BDF8';

      const mat = new THREE.MeshPhysicalMaterial({
        color: displayColor,
        roughness: isCrystal ? 0.08 : atom.element === 'H' ? 0.18 : atom.element === 'C' ? 0.24 : 0.16,
        metalness: isCrystal ? 0.12 : atom.element === 'C' && colorScheme === 'cpk' ? 0.62 : atom.element === 'Na' ? 0.85 : 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        reflectivity: 1.0,
        transparent: isCrystal,
        opacity: isCrystal ? 0.62 : 1.0,
        wireframe: props.renderStyle === 'wireframe',
        emissive: isBondSrc ? '#F59E0B' : isSelected ? '#22D3EE' : remoteColor || '#000000',
        emissiveIntensity: isBondSrc ? 0.95 : isSelected ? 0.72 : remoteColor ? 0.45 : 0,
      });

      const mesh = new THREE.Mesh(
        props.quality === 'low' ? geos.sphereLow : geos.sphereUltra,
        mat,
      );
      mesh.userData = { atomId: atom.id, disposeGeo: false };
      mesh.position.set(atom.x, atom.y, atom.z);
      mesh.scale.setScalar(radius);
      mesh.castShadow = !isCrystal;
      mesh.receiveShadow = true;
      group.add(mesh);

      // Luminous inner quantum nucleus core visible in Crystal mode
      if (isCrystal) {
        const coreMat = new THREE.MeshBasicMaterial({
          color: rimTint,
          transparent: true,
          opacity: 0.92,
        });
        const core = new THREE.Mesh(geos.sphereCore, coreMat);
        core.userData = { disposeGeo: false };
        mesh.add(core);
      }

      // Fresnel rim aura shell for ultra-crisp cinematic edge definition
      if (props.renderStyle !== 'wireframe') {
        const auraMat = new THREE.ShaderMaterial({
          uniforms: {
            uColor: { value: new THREE.Color(isSelected ? '#22D3EE' : rimTint) },
            uIntensity: { value: isSelected ? 0.95 : isCrystal ? 0.62 : 0.42 },
          },
          vertexShader: FRESNEL_VERTEX_SHADER,
          fragmentShader: FRESNEL_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const aura = new THREE.Mesh(geos.sphereLow, auraMat);
        aura.userData = { disposeGeo: false };
        aura.scale.setScalar(1.06);
        mesh.add(aura);
      }

      atomMeshesRef.current.push({
        mesh,
        atomId: atom.id,
        basePos: new THREE.Vector3(atom.x, atom.y, atom.z),
      });

      // Precision dual-ring gimbal indicator on selected / collaborator atom
      if (isSelected || isBondSrc || remoteColor) {
        const ringColor = isBondSrc ? '#F59E0B' : isSelected ? '#22D3EE' : remoteColor!;
        const ringMat = new THREE.MeshBasicMaterial({
          color: ringColor,
          transparent: true,
          opacity: 0.95,
        });
        const ring1 = new THREE.Mesh(geos.ring, ringMat);
        ring1.userData = { disposeGeo: false };
        ring1.scale.setScalar(1.1);
        ring1.rotation.x = Math.PI / 2;
        mesh.add(ring1);

        const ring2 = new THREE.Mesh(geos.ring, ringMat.clone());
        ring2.userData = { disposeGeo: false };
        ring2.scale.setScalar(1.26);
        ring2.rotation.y = Math.PI / 4;
        ring2.rotation.x = Math.PI / 3;
        (ring2.material as THREE.MeshBasicMaterial).opacity = 0.45;
        mesh.add(ring2);
      }
    }

    // Precision machined dual-tone metallic bonds with chamfered collars
    if (props.renderStyle !== 'space-filling') {
      for (const bond of props.molecule.bonds) {
        const a1 = atomMap.get(bond.sourceId);
        const a2 = atomMap.get(bond.targetId);
        if (!a1 || !a2) continue;

        _vA.set(a1.x, a1.y, a1.z);
        _vB.set(a2.x, a2.y, a2.z);
        _vDir.subVectors(_vB, _vA);
        const len = _vDir.length();
        if (len < 0.01) continue;
        _vDir.normalize();
        _quat.setFromUnitVectors(_vUp, _vDir);

        if (Math.abs(_vDir.y) < 0.9) _vPerp.crossVectors(_vDir, _vUp).normalize();
        else _vPerp.set(1, 0, 0).cross(_vDir).normalize();

        const offsets =
          bond.order === 1 ? [0] : bond.order === 2 ? [-0.072, 0.072] : [-0.105, 0, 0.105];
        const bondRad =
          props.renderStyle === 'wireframe'
            ? 0.022
            : bond.order === 1
            ? 0.062
            : bond.order === 2
            ? 0.044
            : 0.036;

        for (const off of offsets) {
          _vOffset.copy(_vPerp).multiplyScalar(off);

          const mat1 = new THREE.MeshPhysicalMaterial({
            color: _color.set(getAtomDisplayColor(a1.element, colorScheme)).lerp(new THREE.Color('#64748B'), 0.35),
            roughness: 0.22,
            metalness: 0.72,
            clearcoat: 0.65,
          });
          const c1 = new THREE.Mesh(geos.cylinder, mat1);
          c1.userData = { disposeGeo: false };
          _vMid.copy(_vA).addScaledVector(_vDir, len * 0.25).add(_vOffset);
          c1.position.copy(_vMid);
          c1.quaternion.copy(_quat);
          c1.scale.set(bondRad, len * 0.5, bondRad);
          c1.castShadow = true;
          group.add(c1);

          const mat2 = new THREE.MeshPhysicalMaterial({
            color: _color.set(getAtomDisplayColor(a2.element, colorScheme)).lerp(new THREE.Color('#64748B'), 0.35),
            roughness: 0.22,
            metalness: 0.72,
            clearcoat: 0.65,
          });
          const c2 = new THREE.Mesh(geos.cylinder, mat2);
          c2.userData = { disposeGeo: false };
          _vMid.copy(_vA).addScaledVector(_vDir, len * 0.75).add(_vOffset);
          c2.position.copy(_vMid);
          c2.quaternion.copy(_quat);
          c2.scale.set(bondRad, len * 0.5, bondRad);
          c2.castShadow = true;
          group.add(c2);

          // Center glowing precision seam collar
          if (props.renderStyle !== 'wireframe' && offsets.length === 1) {
            const seamMat = new THREE.MeshBasicMaterial({
              color: '#38BDF8',
              transparent: true,
              opacity: 0.55,
            });
            const seam = new THREE.Mesh(geos.collar, seamMat);
            seam.userData = { disposeGeo: false };
            _vMid.copy(_vA).addScaledVector(_vDir, len * 0.5).add(_vOffset);
            seam.position.copy(_vMid);
            seam.quaternion.copy(_quat);
            seam.rotateX(Math.PI / 2);
            seam.scale.setScalar(bondRad * 1.18);
            group.add(seam);
          }
        }
      }

      // Holographic π-delocalization ring inside Benzene-like planar aromatic systems
      const rings = detectAromaticRingCenters(props.molecule);
      for (const ring of rings) {
        const aroGeo = new THREE.TorusGeometry(ring.radius, 0.022, 12, 72);
        const aroMat = new THREE.MeshBasicMaterial({
          color: '#22D3EE',
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const aroMesh = new THREE.Mesh(aroGeo, aroMat);
        aroMesh.position.copy(ring.center);
        aroMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ring.normal);
        group.add(aroMesh);
      }
    }

    labelsRef.current = props.molecule.atoms.map((a) => ({
      atomId: a.id,
      element: a.element,
      x: a.x,
      y: a.y,
      z: a.z,
    }));
  }, [
    props.molecule,
    props.renderStyle,
    props.quality,
    props.showMolecule,
    props.selectedAtomId,
    props.bondSourceAtomId,
    props.participants,
    props.myId,
    props.atomColorScheme,
  ]);

  // Rebuild orbital cloud when quantum state or quality changes
  useEffect(() => {
    const geo = orbitalGeoRef.current;
    if (!geo) return;
    const count = QUALITY_COUNTS[props.quality];

    const tr = props.activeTransition;
    if (tr && tr.id !== transitionCacheIdRef.current) {
      transitionCacheIdRef.current = tr.id;
      const fromCloud = sampleOrbitalCloud(tr.from, count);
      const toCloud = sampleOrbitalCloud(tr.to, count);
      const curPos = new Float32Array(fromCloud.positions);
      cloudTargetsRef.current = {
        fromPos: fromCloud.positions,
        fromSign: fromCloud.signs,
        fromDen: fromCloud.densities,
        toPos: toCloud.positions,
        toSign: toCloud.signs,
        toDen: toCloud.densities,
        curPos,
        count,
      };
      geo.setAttribute('position', new THREE.BufferAttribute(curPos, 3));
      geo.setAttribute('aSign', new THREE.BufferAttribute(new Float32Array(fromCloud.signs), 1));
      geo.setAttribute('aDensity', new THREE.BufferAttribute(new Float32Array(fromCloud.densities), 1));
      return;
    }

    const cloud = sampleOrbitalCloud(props.quantumState, count);
    const curPos = new Float32Array(cloud.positions);
    cloudTargetsRef.current = {
      fromPos: cloud.positions,
      fromSign: cloud.signs,
      fromDen: cloud.densities,
      toPos: cloud.positions,
      toSign: cloud.signs,
      toDen: cloud.densities,
      curPos,
      count,
    };
    geo.setAttribute('position', new THREE.BufferAttribute(curPos, 3));
    geo.setAttribute('aSign', new THREE.BufferAttribute(new Float32Array(cloud.signs), 1));
    geo.setAttribute('aDensity', new THREE.BufferAttribute(new Float32Array(cloud.densities), 1));
    geo.computeBoundingSphere();
  }, [props.quantumState, props.quality, props.activeTransition]);

  const fallbackProjection = useMemo(() => {
    if (!webglFallback) return null;
    const scale = 64;
    const cx = 240;
    const cy = 180;
    return {
      atoms: props.molecule.atoms.map((a) => ({
        ...a,
        sx: cx + a.x * scale,
        sy: cy - a.y * scale,
      })),
    };
  }, [webglFallback, props.molecule]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#030509] select-none">
      <div
        ref={mountRef}
        className={`w-full h-full ${webglFallback ? 'hidden' : 'block'}`}
        aria-label={`Interactive 3D view of ${props.molecule.name} and ${orbitalLabel(props.quantumState)} quantum orbital`}
      />

      {!webglFallback && props.showLabels && props.showMolecule && (
        <div
          ref={projectedLabelsContainerRef}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {props.molecule.atoms.map((a) => (
            <div
              key={a.id}
              className="absolute top-0 left-0 text-[10px] font-mono tracking-wide text-cyan-100/90 px-1.5 py-0.5 rounded bg-[#030509]/70 border border-cyan-500/25 whitespace-nowrap"
              style={{ willChange: 'transform' }}
            >
              {a.id}
            </div>
          ))}
        </div>
      )}

      {!webglFallback && hoveredAtomLabel && (
        <div className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 text-[11px] font-mono tracking-wide text-cyan-200/90 whitespace-nowrap">
          {hoveredAtomLabel}
        </div>
      )}

      {webglFallback && fallbackProjection && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
          <p className="text-xs font-mono text-amber-300 mb-3">
            2D Projection Mode — WebGL unavailable
          </p>
          <svg viewBox="0 0 480 360" className="w-full max-w-lg rounded-lg border border-slate-800 bg-[#070B14]">
            {props.molecule.bonds.map((b) => {
              const a1 = fallbackProjection.atoms.find((a) => a.id === b.sourceId);
              const a2 = fallbackProjection.atoms.find((a) => a.id === b.targetId);
              if (!a1 || !a2) return null;
              return (
                <line
                  key={b.id}
                  x1={a1.sx}
                  y1={a1.sy}
                  x2={a2.sx}
                  y2={a2.sy}
                  stroke="#64748B"
                  strokeWidth={b.order * 3}
                />
              );
            })}
            {fallbackProjection.atoms.map((a) => (
              <g key={a.id} onClick={() => props.onAtomClick(a.id)} className="cursor-pointer">
                <circle
                  cx={a.sx}
                  cy={a.sy}
                  r={Math.max(12, ELEMENTS[a.element].covalentRadius * 24)}
                  fill={getAtomDisplayColor(a.element, props.atomColorScheme || 'cpk')}
                  stroke={a.id === props.selectedAtomId ? '#22D3EE' : '#030509'}
                  strokeWidth={a.id === props.selectedAtomId ? 3 : 2}
                />
                <text
                  x={a.sx}
                  y={a.sy + 4}
                  textAnchor="middle"
                  className="text-[11px] font-mono font-semibold fill-slate-950"
                >
                  {a.element}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
};
