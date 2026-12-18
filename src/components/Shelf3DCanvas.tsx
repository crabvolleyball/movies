import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CameraPreset, Movie, SortOrder } from '../types/movie';
import {
  computeLibraryLayout,
  type BookcaseSpec,
  type LibraryDimensions,
} from '../lib/collection';
import {
  createBackCoverTexture,
  createBookcasePlaqueTexture,
  createFrontCoverTexture,
  createSpineAtlasPages,
  createSpineTexture,
  createWalnutWoodTextures,
  type SpineAtlasEntry,
} from '../three/dvdTextures';
import {
  buildCozyBookNookEnvironment,
  buildLibraryBookcases,
  type BookcaseMeshHandle,
} from '../three/cozyNookBuilder';

interface Shelf3DCanvasProps {
  movies: Movie[];
  allMovies: Movie[];
  sortBy: SortOrder;
  matchingIds: Set<string>;
  selectedMovieId: string | null;
  hoveredMovieId: string | null;
  focusedBookcaseIndex: number | null;
  cameraPreset: CameraPreset;
  presetVersion: number;
  onHoverMovie: (movie: Movie | null) => void;
  onSelectMovie: (movie: Movie | null, bookcaseIndex: number | null) => void;
  onSelectBookcase: (bookcaseIndex: number) => void;
  onBookcasesChanged?: (bookcases: BookcaseSpec[]) => void;
}

interface MovieAnimState {
  movie: Movie;
  bookcaseIndex: number;
  curX: number;
  curY: number;
  curZ: number;
  curRotY: number;
  curRotX: number;
  curRotZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  targetRotZ: number;
  normalX: number;
  normalZ: number;
  curMatchBrightness: number;
  atlasPage: number;
  instanceIdx: number;
  atlasEntry: SpineAtlasEntry;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _vec3A = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getLibraryCameraPose(
  preset: CameraPreset,
  focusedIndex: number | null,
  bookcases: BookcaseSpec[],
  dimensions: LibraryDimensions,
  aspect = 1.6,
  fovDeg = 46
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const safeAspect = Math.max(aspect, 0.45);
  const vTan = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const hTan = vTan * safeAspect;

  if (focusedIndex !== null && bookcases[focusedIndex]) {
    const spec = bookcases[focusedIndex];
    const cabH = dimensions.cabinetHeight + 0.45;
    const cabW = dimensions.outerWidth + 0.35;
    const distH = cabH / 2 / 0.78 / vTan;
    const distW = cabW / 2 / 0.86 / hTan;
    const dist = Math.max(4.2, distH, distW);
    const dockOffsetY = aspect < 0.8 ? -cabH * 0.22 : -cabH * 0.08;

    const nx = spec.normalX;
    const nz = spec.normalZ;
    const tx = nz;
    const tz = -nx;

    const target = new THREE.Vector3(spec.centerX, dockOffsetY, spec.centerZ);
    if (preset === 'left') {
      return {
        pos: new THREE.Vector3(
          spec.centerX + nx * dist * 0.92 - tx * dist * 0.42,
          dockOffsetY + 0.16,
          spec.centerZ + nz * dist * 0.92 - tz * dist * 0.42
        ),
        target,
      };
    }
    if (preset === 'right') {
      return {
        pos: new THREE.Vector3(
          spec.centerX + nx * dist * 0.92 + tx * dist * 0.42,
          dockOffsetY + 0.16,
          spec.centerZ + nz * dist * 0.92 + tz * dist * 0.42
        ),
        target,
      };
    }
    if (preset === 'browse') {
      const closeDist = Math.max(3.4, dist * 0.68);
      return {
        pos: new THREE.Vector3(
          spec.centerX + nx * closeDist,
          dockOffsetY + 0.1,
          spec.centerZ + nz * closeDist
        ),
        target,
      };
    }
    return {
      pos: new THREE.Vector3(
        spec.centerX + nx * dist,
        dockOffsetY + 0.12,
        spec.centerZ + nz * dist
      ),
      target,
    };
  }

  // Cozy Book Nook Room Overview showing ALL bookcases at once
  const firstCase = bookcases[0];
  const lastCase = bookcases[bookcases.length - 1];
  const maxAbsX = firstCase && lastCase
    ? Math.max(Math.abs(firstCase.centerX), Math.abs(lastCase.centerX)) + dimensions.outerWidth * 0.56
    : 3.0;
  const frontCaseZ = firstCase ? firstCase.centerZ : -4.0;
  const cabH = dimensions.cabinetHeight + 0.75;

  const distByWidth = maxAbsX / 0.88 / hTan;
  const distByHeight = cabH / 2 / 0.56 / vTan;
  const roomZ = Math.min(18.5, Math.max(7.6, frontCaseZ + distByWidth, distByHeight - 1.5));
  const lookZ = bookcases.length > 1 ? -1.9 : -3.4;
  const dockOffsetY = aspect < 0.8 ? -0.95 : -0.48;

  switch (preset) {
    case 'browse':
      return {
        pos: new THREE.Vector3(0, dockOffsetY + 0.45, Math.max(4.8, roomZ * 0.66)),
        target: new THREE.Vector3(0, dockOffsetY - 0.1, -2.5),
      };
    case 'left':
      return {
        pos: new THREE.Vector3(-roomZ * 0.44, dockOffsetY + 0.85, roomZ * 0.86),
        target: new THREE.Vector3(-1.4, dockOffsetY - 0.1, lookZ),
      };
    case 'right':
      return {
        pos: new THREE.Vector3(roomZ * 0.44, dockOffsetY + 0.85, roomZ * 0.86),
        target: new THREE.Vector3(1.4, dockOffsetY - 0.1, lookZ),
      };
    case 'overview':
    default:
      return {
        pos: new THREE.Vector3(0, dockOffsetY + 0.95, roomZ),
        target: new THREE.Vector3(0, dockOffsetY - 0.1, lookZ),
      };
  }
}

export function Shelf3DCanvas({
  movies,
  allMovies,
  sortBy,
  matchingIds,
  selectedMovieId,
  hoveredMovieId,
  focusedBookcaseIndex,
  cameraPreset,
  presetVersion,
  onHoverMovie,
  onSelectMovie,
  onSelectBookcase,
  onBookcasesChanged,
}: Shelf3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  const onHoverRef = useRef(onHoverMovie);
  const onSelectRef = useRef(onSelectMovie);
  const onSelectBookcaseRef = useRef(onSelectBookcase);
  const onBookcasesChangedRef = useRef(onBookcasesChanged);
  const moviesRef = useRef(movies);
  const allMoviesRef = useRef(allMovies);
  const sortByRef = useRef(sortBy);
  const matchingIdsRef = useRef(matchingIds);
  const selectedIdRef = useRef(selectedMovieId);
  const hoveredIdRef = useRef(hoveredMovieId);
  const focusedBookcaseRef = useRef(focusedBookcaseIndex);

  onHoverRef.current = onHoverMovie;
  onSelectRef.current = onSelectMovie;
  onSelectBookcaseRef.current = onSelectBookcase;
  onBookcasesChangedRef.current = onBookcasesChanged;
  moviesRef.current = movies;
  allMoviesRef.current = allMovies;
  sortByRef.current = sortBy;
  matchingIdsRef.current = matchingIds;
  selectedIdRef.current = selectedMovieId;
  hoveredIdRef.current = hoveredMovieId;
  focusedBookcaseRef.current = focusedBookcaseIndex;

  const rebuildAtlasRef = useRef<(() => void) | null>(null);
  const syncLayoutRef = useRef<((animateReorder: boolean) => void) | null>(null);
  const updateFocusCameraRef = useRef<((preset: CameraPreset) => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16120f);
    scene.fog = new THREE.FogExp2(0x16120f, 0.024);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 80);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.minDistance = 2.2;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.minPolarAngle = Math.PI * 0.22;

    // Warm cozy library lighting rig (3 lights max + lamp PointLights inside nook)
    const hemiLight = new THREE.HemisphereLight(0xd9e2f2, 0x2c1e15, 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe1ba, 0.95);
    keyLight.position.set(6.8, 8.2, 5.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -10;
      keyLight.shadow.camera.right = 10;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe08e36, 0.45);
    rimLight.position.set(-5.0, 3.5, 4.5);
    scene.add(rimLight);

    const inspectSpot = new THREE.PointLight(0xffdca8, 0, 4.2, 1.6);
    scene.add(inspectSpot);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const woodTextures = createWalnutWoodTextures(maxAnisotropy);

    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTextures.map,
      bumpMap: woodTextures.bumpMap,
      bumpScale: 0.008,
      color: 0xffffff,
      roughness: 0.76,
      metalness: 0.04,
      envMapIntensity: 0.55,
    });
    const backPanelMat = new THREE.MeshStandardMaterial({
      color: 0x1b1511,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.35,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc89548,
      roughness: 0.26,
      metalness: 0.86,
    });
    const shelfLedMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: new THREE.Color(0xd9822b),
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });

    const nookGroup = new THREE.Group();
    const bookcasesRoot = new THREE.Group();
    const instancedRoot = new THREE.Group();
    scene.add(nookGroup);
    scene.add(bookcasesRoot);
    scene.add(instancedRoot);

    // Hero pulled-out DVD case (ONLY 1 high-detail THREE.Group in the whole scene!)
    const heroDims = { thickness: 0.088, height: 0.64, depth: 0.44 };
    const heroFrontMat = new THREE.MeshStandardMaterial({ color: 0x22201d, roughness: 0.42, metalness: 0.04 });
    const heroBackMat = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.5, metalness: 0.04 });
    const heroSpineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0.04 });
    const heroEdgeMat = new THREE.MeshStandardMaterial({ color: 0x161514, roughness: 0.5, metalness: 0.04 });
    const heroPlasticMat = new THREE.MeshStandardMaterial({ color: 0x181716, roughness: 0.36, metalness: 0.08 });
    const heroDiscMat = new THREE.MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.16, metalness: 0.92 });

    const heroBodyGeo = new THREE.BoxGeometry(heroDims.thickness, heroDims.height, heroDims.depth);
    const heroLipGeo = new THREE.BoxGeometry(heroDims.thickness + 0.008, 0.016, heroDims.depth + 0.008);
    const heroDiscGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.01, 20);

    const heroGroup = new THREE.Group();
    heroGroup.rotation.order = 'YXZ';
    heroGroup.visible = false;

    const heroBodyMesh = new THREE.Mesh(heroBodyGeo, [
      heroFrontMat,
      heroBackMat,
      heroEdgeMat,
      heroEdgeMat,
      heroSpineMat,
      heroEdgeMat,
    ]);
    heroGroup.add(heroBodyMesh);

    const heroTopLip = new THREE.Mesh(heroLipGeo, heroPlasticMat);
    heroTopLip.position.y = heroDims.height / 2 - 0.004;
    heroGroup.add(heroTopLip);

    const heroBotLip = new THREE.Mesh(heroLipGeo, heroPlasticMat);
    heroBotLip.position.y = -heroDims.height / 2 + 0.004;
    heroGroup.add(heroBotLip);

    const heroDiscPeek = new THREE.Mesh(heroDiscGeo, heroDiscMat);
    heroDiscPeek.rotation.z = Math.PI / 2;
    heroDiscPeek.position.set(0, 0.05, -0.02);
    heroGroup.add(heroDiscPeek);

    scene.add(heroGroup);

    // LRU Cover cache for Hero Case inspection (bounded to 12)
    const coverCache = new Map<
      string,
      { frontTex: THREE.CanvasTexture; backTex: THREE.CanvasTexture; spineTex: THREE.CanvasTexture }
    >();
    const MAX_COVER_CACHE = 12;
    let activeHeroLoadedId: string | null = null;
    let heroPull = 0;
    let heroLift = 0;
    let heroSwingY = 0;
    let heroTiltX = 0;

    function assignHeroMovie(movie: Movie) {
      if (activeHeroLoadedId === movie.id) return;
      activeHeroLoadedId = movie.id;
      let entry = coverCache.get(movie.id);
      if (entry) {
        coverCache.delete(movie.id);
        coverCache.set(movie.id, entry);
      } else {
        entry = {
          frontTex: createFrontCoverTexture(movie, maxAnisotropy, () => requestRender()),
          backTex: createBackCoverTexture(movie, maxAnisotropy),
          spineTex: createSpineTexture(movie, maxAnisotropy),
        };
        coverCache.set(movie.id, entry);
        while (coverCache.size > MAX_COVER_CACHE) {
          const oldest = coverCache.keys().next().value;
          if (!oldest || oldest === movie.id) break;
          const evicted = coverCache.get(oldest);
          coverCache.delete(oldest);
          if (evicted) {
            evicted.frontTex.dispose();
            evicted.backTex.dispose();
            evicted.spineTex.dispose();
          }
        }
      }
      heroFrontMat.map = entry.frontTex;
      heroFrontMat.color.setHex(0xffffff);
      heroFrontMat.needsUpdate = true;

      heroBackMat.map = entry.backTex;
      heroBackMat.color.setHex(0xffffff);
      heroBackMat.needsUpdate = true;

      heroSpineMat.map = entry.spineTex;
      heroSpineMat.color.setHex(0xffffff);
      heroSpineMat.needsUpdate = true;
    }

    // Instanced Spine Atlas & Case Body Pools
    let atlasPages: THREE.CanvasTexture[] = [];
    let atlasEntries = new Map<string, SpineAtlasEntry>();
    let atlasMovieSignature = '';

    interface SpinePagePool {
      mesh: THREE.InstancedMesh;
      geo: THREE.PlaneGeometry;
      mat: THREE.MeshStandardMaterial;
      uvAttr: THREE.InstancedBufferAttribute;
      movieIds: string[];
      states: MovieAnimState[];
    }
    let spinePools: SpinePagePool[] = [];
    let bodyInstancedMesh: THREE.InstancedMesh | null = null;
    let bodyGeo: THREE.BoxGeometry | null = null;
    let bodyMat: THREE.MeshStandardMaterial | null = null;
    let maxCapacity = 0;

    let nookResources: ReturnType<typeof buildCozyBookNookEnvironment> | null = null;
    let bookcaseResources: ReturnType<typeof buildLibraryBookcases> | null = null;
    let bookcaseHandles: BookcaseMeshHandle[] = [];
    let bookcaseHitMeshes: THREE.Mesh[] = [];
    let currentBookcases: BookcaseSpec[] = [];
    let currentDims: LibraryDimensions = computeLibraryLayout([], 'title').dimensions;
    let lastBookcaseSignature = '';
    let lastFocusedPlaqueIdx: number | null = null;

    const animStates = new Map<string, MovieAnimState>();
    let activeDisplayStates: MovieAnimState[] = [];
    let pointerHoveredId: string | null = null;

    // Camera transition state
    let camTransitionActive = false;
    const camTargetPos = new THREE.Vector3();
    const camTargetLook = new THREE.Vector3();

    function disposeInstancedPools() {
      while (instancedRoot.children.length > 0) {
        instancedRoot.remove(instancedRoot.children[0]);
      }
      for (const pool of spinePools) {
        pool.geo.dispose();
        pool.mat.dispose();
      }
      spinePools = [];
      if (bodyGeo) bodyGeo.dispose();
      if (bodyMat) bodyMat.dispose();
      bodyGeo = null;
      bodyMat = null;
      bodyInstancedMesh = null;
    }

    function disposeAtlasTextures() {
      for (const tex of atlasPages) tex.dispose();
      atlasPages = [];
      atlasEntries.clear();
    }

    function rebuildAtlasAndPools() {
      const poolSource = allMoviesRef.current;
      const sig = `${poolSource.length}:${poolSource[0]?.id ?? ''}:${poolSource[poolSource.length - 1]?.id ?? ''}`;
      if (sig === atlasMovieSignature && spinePools.length > 0) return;
      atlasMovieSignature = sig;

      disposeInstancedPools();
      disposeAtlasTextures();

      const built = createSpineAtlasPages(poolSource, maxAnisotropy);
      atlasPages = built.pages;
      atlasEntries = built.entries;
      maxCapacity = Math.max(poolSource.length + 32, 256);

      // Shared instanced DVD case bodies (single draw call for all 670+ DVDs!)
      bodyGeo = new THREE.BoxGeometry(
        heroDims.thickness,
        heroDims.height,
        heroDims.depth - 0.006
      );
      bodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.48,
        metalness: 0.06,
        envMapIntensity: 0.35,
      });
      bodyInstancedMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, maxCapacity);
      bodyInstancedMesh.frustumCulled = false;
      bodyInstancedMesh.count = 0;
      instancedRoot.add(bodyInstancedMesh);

      // One InstancedMesh per 256-spine atlas page (~3 draw calls total!)
      const perPageCap = 256;
      spinePools = atlasPages.map((atlasTex, pageIdx) => {
        const geo = new THREE.PlaneGeometry(heroDims.thickness * 0.94, heroDims.height * 0.96);
        geo.translate(0, 0, heroDims.depth / 2 + 0.002);

        const uvArray = new Float32Array(perPageCap * 4);
        const uvAttr = new THREE.InstancedBufferAttribute(uvArray, 4);
        uvAttr.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aAtlasUv', uvAttr);

        const mat = new THREE.MeshStandardMaterial({
          map: atlasTex,
          color: 0xffffff,
          roughness: 0.78,
          metalness: 0.02,
          envMapIntensity: 0.08,
        });
        mat.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <uv_pars_vertex>',
              `#include <uv_pars_vertex>\nattribute vec4 aAtlasUv;`
            )
            .replace(
              '#include <uv_vertex>',
              `#include <uv_vertex>\nvMapUv = aAtlasUv.xy + vMapUv * aAtlasUv.zw;`
            );
        };
        mat.customProgramCacheKey = () => `shelfcut-spine-atlas-v1-${pageIdx}`;

        const mesh = new THREE.InstancedMesh(geo, mat, perPageCap);
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.userData.atlasPage = pageIdx;
        instancedRoot.add(mesh);

        return {
          mesh,
          geo,
          mat,
          uvAttr,
          movieIds: [],
          states: [],
        };
      });
    }

    function updateBookcasePlaques(focusedIdx: number | null) {
      if (lastFocusedPlaqueIdx === focusedIdx && bookcaseHandles.length > 0) return;
      lastFocusedPlaqueIdx = focusedIdx;
      bookcaseHandles.forEach((h) => {
        const spec = currentBookcases[h.bookcaseIndex];
        if (!spec) return;
        const isFocused = focusedIdx === h.bookcaseIndex;
        const newTex = createBookcasePlaqueTexture(
          spec.label,
          spec.rangeLabel,
          isFocused,
          maxAnisotropy
        );
        h.plaqueTex.dispose();
        h.plaqueTex = newTex;
        h.plaqueMat.map = newTex;
        h.plaqueMat.emissive.setHex(isFocused ? 0x5c3610 : 0x1c1208);
        h.plaqueMat.emissiveIntensity = isFocused ? 0.55 : 0.22;
        h.plaqueMat.needsUpdate = true;
      });
    }

    function syncLibraryLayout(animateReorder: boolean) {
      rebuildAtlasAndPools();

      const displayList = moviesRef.current;
      const { bookcases, slots, dimensions } = computeLibraryLayout(
        displayList,
        sortByRef.current
      );
      currentBookcases = bookcases;
      currentDims = dimensions;
      onBookcasesChangedRef.current?.(bookcases);

      // Rebuild cozy nook room & bookcases if bookcase geometry or labels changed
      const bookcaseSig = bookcases
        .map((b) => `${b.index}:${b.rangeLabel}:${b.centerX.toFixed(2)}`)
        .join('|');

      if (!nookResources || nookResources.nookGroup.children.length === 0) {
        nookResources?.dispose();
        nookResources = buildCozyBookNookEnvironment(dimensions, maxAnisotropy, isSoftwareGl);
        nookGroup.add(nookResources.nookGroup);
      }

      if (bookcaseSig !== lastBookcaseSignature) {
        lastBookcaseSignature = bookcaseSig;
        while (bookcasesRoot.children.length > 0) {
          bookcasesRoot.remove(bookcasesRoot.children[0]);
        }
        bookcaseResources?.dispose();
        bookcaseResources = buildLibraryBookcases(
          bookcases,
          dimensions,
          focusedBookcaseRef.current,
          woodMat,
          backPanelMat,
          brassMat,
          shelfLedMat,
          maxAnisotropy,
          isSoftwareGl
        );
        bookcasesRoot.add(bookcaseResources.root);
        bookcaseHandles = bookcaseResources.handles;
        bookcaseHitMeshes = bookcaseResources.hitMeshes;
        lastFocusedPlaqueIdx = focusedBookcaseRef.current;
      } else {
        updateBookcasePlaques(focusedBookcaseRef.current);
      }

      // Reset pool buckets
      for (const pool of spinePools) {
        pool.movieIds = [];
        pool.states = [];
      }

      const nextDisplayStates: MovieAnimState[] = [];
      const movieById = new Map(displayList.map((m) => [m.id, m]));
      const activeIds = new Set<string>();

      slots.forEach((slot) => {
        const movie = movieById.get(slot.movieId);
        if (!movie) return;
        const atlasEntry = atlasEntries.get(movie.id);
        if (!atlasEntry) return;
        const pool = spinePools[atlasEntry.page];
        if (!pool) return;

        activeIds.add(movie.id);
        const existing = animStates.get(movie.id);
        const instanceIdx = pool.movieIds.length;
        pool.movieIds.push(movie.id);

        const uvOffset = instanceIdx * 4;
        const uvArr = pool.uvAttr.array as Float32Array;
        uvArr[uvOffset] = atlasEntry.u0;
        uvArr[uvOffset + 1] = atlasEntry.v0;
        uvArr[uvOffset + 2] = atlasEntry.uScale;
        uvArr[uvOffset + 3] = atlasEntry.vScale;

        const state: MovieAnimState = existing
          ? {
              ...existing,
              movie,
              bookcaseIndex: slot.bookcaseIndex,
              targetX: slot.worldX,
              targetY: slot.worldY,
              targetZ: slot.worldZ,
              targetRotY: slot.rotY,
              targetRotZ: slot.restRotZ,
              normalX: slot.normalX,
              normalZ: slot.normalZ,
              atlasPage: atlasEntry.page,
              instanceIdx,
              atlasEntry,
            }
          : {
              movie,
              bookcaseIndex: slot.bookcaseIndex,
              curX: slot.worldX,
              curY: slot.worldY,
              curZ: slot.worldZ,
              curRotY: slot.rotY,
              curRotX: 0,
              curRotZ: slot.restRotZ,
              targetX: slot.worldX,
              targetY: slot.worldY,
              targetZ: slot.worldZ,
              targetRotY: slot.rotY,
              targetRotZ: slot.restRotZ,
              normalX: slot.normalX,
              normalZ: slot.normalZ,
              curMatchBrightness: 1,
              atlasPage: atlasEntry.page,
              instanceIdx,
              atlasEntry,
            };

        if (!animateReorder) {
          state.curX = state.targetX;
          state.curY = state.targetY;
          state.curZ = state.targetZ;
          state.curRotY = state.targetRotY;
          state.curRotZ = state.targetRotZ;
        }

        animStates.set(movie.id, state);
        pool.states.push(state);
        nextDisplayStates.push(state);
      });

      // Prune movies no longer in displayed list
      for (const id of animStates.keys()) {
        if (!activeIds.has(id)) {
          animStates.delete(id);
        }
      }

      activeDisplayStates = nextDisplayStates;

      for (const pool of spinePools) {
        pool.mesh.count = pool.states.length;
        pool.uvAttr.needsUpdate = true;
      }
      if (bodyInstancedMesh) {
        bodyInstancedMesh.count = activeDisplayStates.length;
      }

      // Snap camera on initial mount
      if (!animateReorder && !camTransitionActive) {
        const pose = getLibraryCameraPose(
          cameraPreset,
          focusedBookcaseRef.current,
          currentBookcases,
          currentDims,
          camera.aspect,
          camera.fov
        );
        camera.position.copy(pose.pos);
        controls.target.copy(pose.target);
        controls.update();
      }
    }

    rebuildAtlasRef.current = () => {
      atlasMovieSignature = '';
      syncLibraryLayout(false);
      requestRender();
    };

    syncLayoutRef.current = (animateReorder: boolean) => {
      syncLibraryLayout(animateReorder);
      requestRender();
    };

    updateFocusCameraRef.current = (preset: CameraPreset) => {
      updateBookcasePlaques(focusedBookcaseRef.current);
      const pose = getLibraryCameraPose(
        preset,
        focusedBookcaseRef.current,
        currentBookcases,
        currentDims,
        camera.aspect,
        camera.fov
      );
      camTargetPos.copy(pose.pos);
      camTargetLook.copy(pose.target);
      camTransitionActive = true;
      requestRender();
    };

    syncLibraryLayout(false);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Fast analytic OBB ray-box picking across active DVD instances + bookcase hitboxes
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dvdLocalBox = new THREE.Box3(
      new THREE.Vector3(-heroDims.thickness * 0.56, -heroDims.height * 0.52, -heroDims.depth * 0.52),
      new THREE.Vector3(heroDims.thickness * 0.56, heroDims.height * 0.52, heroDims.depth * 0.52 + 0.04)
    );
    const localRay = new THREE.Ray();
    const hitPt = new THREE.Vector3();
    let lastRaycastTime = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickTarget = (
      clientX: number,
      clientY: number
    ): { movie: Movie | null; bookcaseIndex: number | null } => {
      updatePointer(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      const caseHits = raycaster.intersectObjects(bookcaseHitMeshes, false);
      const hitBookcaseSet = new Set<number>();
      for (const h of caseHits) {
        const idx = h.object.userData.bookcaseIndex as number | undefined;
        if (idx !== undefined) hitBookcaseSet.add(idx);
      }

      const canPickIndividualDvd =
        focusedBookcaseRef.current !== null ||
        camera.position.distanceTo(controls.target) < 6.5;

      if (canPickIndividualDvd) {
        let bestState: MovieAnimState | null = null;
        let bestDistSq = Infinity;
        const orig = raycaster.ray.origin;
        const dir = raycaster.ray.direction;

        for (let i = 0; i < activeDisplayStates.length; i++) {
          const s = activeDisplayStates[i];
          if (hitBookcaseSet.size > 0 && !hitBookcaseSet.has(s.bookcaseIndex)) {
            continue;
          }
          const cosY = Math.cos(-s.curRotY);
          const sinY = Math.sin(-s.curRotY);
          const dx = orig.x - s.curX;
          const dy = orig.y - s.curY;
          const dz = orig.z - s.curZ;
          localRay.origin.set(dx * cosY + dz * sinY, dy, -dx * sinY + dz * cosY);
          localRay.direction.set(
            dir.x * cosY + dir.z * sinY,
            dir.y,
            -dir.x * sinY + dir.z * cosY
          );

          if (localRay.intersectBox(dvdLocalBox, hitPt)) {
            const dSq = localRay.origin.distanceToSquared(hitPt);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestState = s;
            }
          }
        }

        if (bestState) {
          return { movie: bestState.movie, bookcaseIndex: bestState.bookcaseIndex };
        }
      }

      if (caseHits.length > 0) {
        const bIdx = caseHits[0].object.userData.bookcaseIndex as number | undefined;
        return { movie: null, bookcaseIndex: bIdx ?? null };
      }

      return { movie: null, bookcaseIndex: null };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastTime < 35) return;
      lastRaycastTime = now;

      const hit = pickTarget(e.clientX, e.clientY);
      const hitId = hit.movie?.id ?? null;
      canvas.style.cursor = hit.movie || hit.bookcaseIndex !== null ? 'pointer' : 'grab';

      if (hitId !== pointerHoveredId) {
        pointerHoveredId = hitId;
        onHoverRef.current(hit.movie);
        requestRender();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return;

      const hit = pickTarget(e.clientX, e.clientY);
      if (hit.movie) {
        onSelectRef.current(hit.movie, hit.bookcaseIndex);
      } else if (hit.bookcaseIndex !== null) {
        onSelectBookcaseRef.current(hit.bookcaseIndex);
      } else {
        onSelectRef.current(null, null);
      }
      requestRender();
    };

    const onPointerLeave = () => {
      if (pointerHoveredId !== null) {
        pointerHoveredId = null;
        canvas.style.cursor = 'grab';
        onHoverRef.current(null);
        requestRender();
      }
    };

    const onControlsStart = () => {
      camTransitionActive = false;
      canvas.style.cursor = 'grabbing';
    };

    const onControlsChange = () => {
      requestRender();
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    controls.addEventListener('start', onControlsStart);
    controls.addEventListener('change', onControlsChange);

    // On-demand render scheduler with afterDraw() pacing on software WebGL
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTickMs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl.fenceSync) {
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

    function stepAnimations(dt: number): boolean {
      let needsAnotherFrame = false;
      const clampedDt = Math.min(dt, 0.08);
      const lambda = isSoftwareGl ? 22 : 12;

      if (camTransitionActive) {
        const camLambda = isSoftwareGl ? 18 : 7.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, camLambda, clampedDt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, camLambda, clampedDt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, camLambda, clampedDt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetLook.x, camLambda, clampedDt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetLook.y, camLambda, clampedDt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetLook.z, camLambda, clampedDt);

        if (
          camera.position.distanceTo(camTargetPos) < 0.025 &&
          controls.target.distanceTo(camTargetLook) < 0.025
        ) {
          camera.position.copy(camTargetPos);
          controls.target.copy(camTargetLook);
          camTransitionActive = false;
        } else {
          needsAnotherFrame = true;
        }
      }

      const activeId = selectedIdRef.current ?? hoveredIdRef.current ?? pointerHoveredId;
      const matchSet = matchingIdsRef.current;
      let activeState: MovieAnimState | null = null;

      // Update all 670+ instances in a single fast typed pass
      for (let i = 0; i < activeDisplayStates.length; i++) {
        const st = activeDisplayStates[i];
        const isActive = st.movie.id === activeId;
        const isMatch = matchSet.has(st.movie.id);

        if (isActive) {
          activeState = st;
        }

        const pullZ = isMatch ? 0.025 : -0.02;
        const goalX = st.targetX + st.normalX * pullZ;
        const goalY = st.targetY;
        const goalZ = st.targetZ + st.normalZ * pullZ;

        st.curX = THREE.MathUtils.damp(st.curX, goalX, lambda, clampedDt);
        st.curY = THREE.MathUtils.damp(st.curY, goalY, lambda, clampedDt);
        st.curZ = THREE.MathUtils.damp(st.curZ, goalZ, lambda, clampedDt);
        st.curRotY = THREE.MathUtils.damp(st.curRotY, st.targetRotY, lambda, clampedDt);
        st.curRotZ = THREE.MathUtils.damp(st.curRotZ, st.targetRotZ, lambda, clampedDt);

        const targetBrightness = isMatch ? 1.0 : 0.28;
        st.curMatchBrightness = THREE.MathUtils.damp(
          st.curMatchBrightness,
          targetBrightness,
          lambda,
          clampedDt
        );

        if (
          Math.abs(st.curX - goalX) > 0.004 ||
          Math.abs(st.curY - goalY) > 0.004 ||
          Math.abs(st.curZ - goalZ) > 0.004 ||
          Math.abs(st.curMatchBrightness - targetBrightness) > 0.015
        ) {
          needsAnotherFrame = true;
        }

        // Hide active case in InstancedMesh so detailed Hero Case takes its place
        if (isActive) {
          _dummy.position.set(st.curX, st.curY, st.curZ);
          _dummy.scale.set(0, 0, 0);
        } else {
          _dummy.position.set(st.curX, st.curY, st.curZ);
          _dummy.rotation.set(0, st.curRotY, st.curRotZ);
          _dummy.scale.set(1, 1, 1);
        }
        _dummy.updateMatrix();

        const pool = spinePools[st.atlasPage];
        if (pool) {
          pool.mesh.setMatrixAt(st.instanceIdx, _dummy.matrix);
          _color.setRGB(st.curMatchBrightness, st.curMatchBrightness, st.curMatchBrightness);
          pool.mesh.setColorAt(st.instanceIdx, _color);
        }
        if (bodyInstancedMesh) {
          bodyInstancedMesh.setMatrixAt(i, _dummy.matrix);
          const bodyShade = st.curMatchBrightness * 0.14;
          _color.setRGB(bodyShade, bodyShade * 0.95, bodyShade * 0.9);
          bodyInstancedMesh.setColorAt(i, _color);
        }
      }

      for (const pool of spinePools) {
        pool.mesh.instanceMatrix.needsUpdate = true;
        if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
      }
      if (bodyInstancedMesh) {
        bodyInstancedMesh.instanceMatrix.needsUpdate = true;
        if (bodyInstancedMesh.instanceColor) bodyInstancedMesh.instanceColor.needsUpdate = true;
      }

      // Animate Hero Pulled-Out DVD Case ("Hand grabbing it off the shelf")
      if (activeState) {
        assignHeroMovie(activeState.movie);
        heroGroup.visible = true;

        const targetPull = 0.56;
        const targetLift = 0.065;
        const targetSwing = -1.08;
        const targetTilt = -0.06;

        heroPull = THREE.MathUtils.damp(heroPull, targetPull, lambda, clampedDt);
        heroLift = THREE.MathUtils.damp(heroLift, targetLift, lambda, clampedDt);
        heroSwingY = THREE.MathUtils.damp(heroSwingY, targetSwing, lambda, clampedDt);
        heroTiltX = THREE.MathUtils.damp(heroTiltX, targetTilt, lambda, clampedDt);

        heroGroup.position.set(
          activeState.curX + activeState.normalX * heroPull,
          activeState.curY + heroLift,
          activeState.curZ + activeState.normalZ * heroPull
        );
        heroGroup.rotation.set(heroTiltX, activeState.curRotY + heroSwingY, 0);

        _vec3A.set(
          activeState.curX + activeState.normalX * 1.15,
          activeState.curY + 0.16,
          activeState.curZ + activeState.normalZ * 1.15
        );
        inspectSpot.position.lerp(_vec3A, 1 - Math.exp(-10 * clampedDt));
        inspectSpot.intensity = THREE.MathUtils.damp(inspectSpot.intensity, 2.4, 10, clampedDt);

        if (
          Math.abs(heroPull - targetPull) > 0.004 ||
          Math.abs(heroSwingY - targetSwing) > 0.005
        ) {
          needsAnotherFrame = true;
        }
      } else {
        heroGroup.visible = false;
        heroPull = 0;
        heroLift = 0;
        heroSwingY = 0;
        heroTiltX = 0;
        inspectSpot.intensity = THREE.MathUtils.damp(inspectSpot.intensity, 0, 10, clampedDt);
        if (inspectSpot.intensity > 0.05) needsAnotherFrame = true;
      }

      return needsAnotherFrame;
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = (now - lastTickMs) / 1000;
        lastTickMs = now;

        const keepAnimating = stepAnimations(dt);
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || keepAnimating) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    requestRender();

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      const pose = getLibraryCameraPose(
        'overview',
        focusedBookcaseRef.current,
        currentBookcases,
        currentDims,
        camera.aspect,
        camera.fov
      );
      camera.position.copy(pose.pos);
      controls.target.copy(pose.target);
      controls.update();
      requestRender();
    };

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();

      disposeInstancedPools();
      disposeAtlasTextures();
      nookResources?.dispose();
      bookcaseResources?.dispose();

      for (const entry of coverCache.values()) {
        entry.frontTex.dispose();
        entry.backTex.dispose();
        entry.spineTex.dispose();
      }
      coverCache.clear();

      heroBodyGeo.dispose();
      heroLipGeo.dispose();
      heroDiscGeo.dispose();
      heroFrontMat.dispose();
      heroBackMat.dispose();
      heroSpineMat.dispose();
      heroEdgeMat.dispose();
      heroPlasticMat.dispose();
      heroDiscMat.dispose();

      woodTextures.map.dispose();
      woodTextures.bumpMap.dispose();
      woodMat.dispose();
      backPanelMat.dispose();
      brassMat.dispose();
      shelfLedMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  // Rebuild spine atlas only when full movie collection changes (e.g. Add Movie or Sheet Sync)
  useEffect(() => {
    rebuildAtlasRef.current?.();
  }, [allMovies]);

  // Smoothly rearrange all bookcases in real time when sort or isolated filter list changes
  useEffect(() => {
    syncLayoutRef.current?.(true);
  }, [movies, sortBy]);

  // Smoothly glide camera when clicking a bookcase or switching Room View / preset
  useEffect(() => {
    updateFocusCameraRef.current?.(cameraPreset);
  }, [focusedBookcaseIndex, cameraPreset, presetVersion]);

  // Trigger render on hover/select/filter dim updates
  useEffect(() => {
    requestRenderRef.current?.();
  }, [matchingIds, selectedMovieId, hoveredMovieId]);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#16120f]"
      data-testid="shelf-3d-viewport"
    >
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#16120f]/95 p-8 text-center">
          <div className="max-w-md space-y-3 border border-[#302B27] bg-[#1A1816] p-6 rounded-xl">
            <h2 className="text-xl font-semibold text-[#F5F2EB]">3D Library Preview Unavailable</h2>
            <p className="text-sm text-[#A8A095]">
              WebGL rendering was interrupted in this browser context. You can still browse, filter, run Roulette, and play Bracket mode below.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
