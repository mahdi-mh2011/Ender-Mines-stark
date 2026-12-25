import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ORES, ZONES } from '../data/gameConfig';
import {
  buildPedestalGroup,
  buildPickaxeGroup,
  buildSkinCompanionGroup,
  buildZoneEnvironment,
  disposeObject3D,
} from '../three/models';
import { createCrackTexture, createOreTextures } from '../three/textures';
import { FloatingHit, OreId, SkinId, ZoneId } from '../types/game';

interface MiningCanvasProps {
  zoneId: ZoneId;
  oreId: OreId;
  oreHp: number;
  oreMaxHp: number;
  blocksBroken: number;
  externalStrikeSeq: number;
  externalHoldActive?: boolean;
  cameraOrbitMode?: boolean;
  resetCameraSeq?: number;
  pickaxeLevel: number;
  equippedSkin: SkinId | null;
  swingIntervalMs: number;
  isModalOpen: boolean;
  floatingHits: FloatingHit[];
  onSwingStrike: (screenX: number, screenY: number) => void;
}

interface Shard {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  active: boolean;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getDefaultCameraPose(width: number, height: number) {
  const aspect = width / Math.max(1, height);
  if (aspect < 0.85) {
    // Portrait phone: wider FOV & slightly elevated target so cube sits clear of bottom thumb controls
    return {
      fov: 54,
      position: new THREE.Vector3(0.35, 3.65, 7.6),
      target: new THREE.Vector3(-0.2, 1.4, 0),
    };
  }
  return {
    fov: 44,
    position: new THREE.Vector3(0.6, 3.8, 6.9),
    target: new THREE.Vector3(0, 1.75, 0),
  };
}

export const MiningCanvas: React.FC<MiningCanvasProps> = ({
  zoneId,
  oreId,
  oreHp,
  oreMaxHp,
  blocksBroken,
  externalStrikeSeq,
  externalHoldActive = false,
  cameraOrbitMode = false,
  resetCameraSeq = 0,
  pickaxeLevel,
  equippedSkin,
  swingIntervalMs,
  isModalOpen,
  floatingHits,
  onSwingStrike,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({ onSwingStrike });
  callbacksRef.current.onSwingStrike = onSwingStrike;

  const stateRef = useRef({
    zoneId,
    oreId,
    oreHp,
    oreMaxHp,
    blocksBroken,
    externalStrikeSeq,
    externalHoldActive,
    cameraOrbitMode,
    resetCameraSeq,
    pickaxeLevel,
    equippedSkin,
    swingIntervalMs,
    isModalOpen,
  });
  stateRef.current = {
    zoneId,
    oreId,
    oreHp,
    oreMaxHp,
    blocksBroken,
    externalStrikeSeq,
    externalHoldActive,
    cameraOrbitMode,
    resetCameraSeq,
    pickaxeLevel,
    equippedSkin,
    swingIntervalMs,
    isModalOpen,
  };

  const sceneHandlesRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    maxAnisotropy: number;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    zonePointLight: THREE.PointLight;
    oreGroup: THREE.Group;
    oreMesh: THREE.Mesh;
    crackMesh: THREE.Mesh;
    crackTextures: THREE.CanvasTexture[];
    pedestalRoot: THREE.Group;
    envRoot: THREE.Group;
    pickaxePivot: THREE.Group;
    skinRoot: THREE.Group;
    shards: Shard[];
    motesMesh: THREE.InstancedMesh;
    motesData: { x: number; y: number; z: number; speed: number; phase: number }[];
    lastZone: ZoneId | null;
    lastOre: OreId | null;
    lastBlocksBroken: number;
    lastExternalStrikeSeq: number;
    lastResetCameraSeq: number;
    lastOrbitMode: boolean | null;
    lastPickaxe: number;
    lastSkin: SkinId | null | undefined;
    lastCrackStage: number;
    swingAnim: number;
    hitRecoil: number;
    holdActive: boolean;
    lastStrikeAt: number;
    cheerTimer: number;
  } | null>(null);

  const spawnShards = (count: number, burstPower: number, oreDefId: OreId) => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const oreDef = ORES[oreDefId];
    let spawned = 0;
    for (let i = 0; i < h.shards.length && spawned < count; i++) {
      const shard = h.shards[i];
      if (shard.active) continue;
      shard.active = true;
      shard.life = 0;
      shard.maxLife = 0.55 + Math.random() * 0.45;

      const mat = shard.mesh.material as THREE.MeshStandardMaterial;
      mat.color.set(Math.random() > 0.38 ? oreDef.veinColor : oreDef.baseColor);
      if (oreDef.emissiveColor && Math.random() > 0.45) {
        mat.emissive.set(oreDef.emissiveColor);
        mat.emissiveIntensity = oreDef.emissiveIntensity ?? 0.4;
      } else {
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }

      const angle = Math.random() * Math.PI * 2;
      const horiz = (1.6 + Math.random() * 2.8) * burstPower;
      shard.vx = Math.cos(angle) * horiz;
      shard.vy = (2.8 + Math.random() * 3.6) * burstPower;
      shard.vz = Math.sin(angle) * horiz;
      shard.rx = (Math.random() - 0.5) * 14;
      shard.ry = (Math.random() - 0.5) * 14;

      shard.mesh.position.set(
        (Math.random() - 0.5) * 0.85,
        2.05 + (Math.random() - 0.5) * 0.75,
        (Math.random() - 0.5) * 0.85
      );
      const s = 0.08 + Math.random() * 0.12;
      shard.mesh.scale.set(s, s, s);
      shard.mesh.visible = true;
      spawned++;
    }
  };

  const triggerStrike = () => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const now = performance.now();
    if (now - h.lastStrikeAt < stateRef.current.swingIntervalMs) return;
    h.lastStrikeAt = now;

    h.swingAnim = 1.0;
    h.hitRecoil = 1.0;

    _vec3.set(0, 2.35, 0);
    _vec3.project(h.camera);
    const rect = h.renderer.domElement.getBoundingClientRect();
    const sx = rect.left + ((_vec3.x + 1) / 2) * rect.width;
    const sy = rect.top + ((-_vec3.y + 1) / 2) * rect.height;

    spawnShards(7, 0.85, stateRef.current.oreId);
    callbacksRef.current.onSwingStrike(sx, sy);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const scene = new THREE.Scene();
    const initZone = ZONES[stateRef.current.zoneId];
    scene.background = new THREE.Color(initZone.skyHex);
    scene.fog = new THREE.FogExp2(initZone.fogHex, 0.042);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const initPose = getDefaultCameraPose(width, height);
    const camera = new THREE.PerspectiveCamera(initPose.fov, width / height, 0.1, 100);
    camera.position.copy(initPose.position);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(
      initZone.hemiSkyHex,
      initZone.hemiGroundHex,
      0.75
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(initZone.keyLightHex, 1.9);
    keyLight.position.set(5.5, 9, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    const d = 6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#a855f7', 0.9);
    rimLight.position.set(-5, 4, -6);
    scene.add(rimLight);

    const zonePointLight = new THREE.PointLight(initZone.glowHex, 3.2, 12, 1.6);
    zonePointLight.position.set(0, 2.3, 1.2);
    scene.add(zonePointLight);

    // OrbitControls: Right-drag / 2-finger pinch-rotate always available;
    // Left-click / 1-finger tap is dedicated to mining unless cameraOrbitMode is enabled!
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initPose.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 4.5;
    controls.maxDistance = 11.2;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;

    const applyControlsMode = (orbitMode: boolean) => {
      if (orbitMode) {
        controls.mouseButtons = {
          LEFT: THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.ROTATE,
        };
        controls.touches = {
          ONE: THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_ROTATE,
        };
      } else {
        controls.mouseButtons = {
          LEFT: null as unknown as THREE.MOUSE,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.ROTATE,
        };
        controls.touches = {
          ONE: null as unknown as THREE.TOUCH,
          TWO: THREE.TOUCH.DOLLY_ROTATE,
        };
      }
    };
    applyControlsMode(stateRef.current.cameraOrbitMode);
    controls.update();

    const envRoot = new THREE.Group();
    scene.add(envRoot);

    const pedestalRoot = new THREE.Group();
    scene.add(pedestalRoot);

    const oreGroup = new THREE.Group();
    oreGroup.position.set(0, 2.05, 0);
    scene.add(oreGroup);

    const oreGeo = new THREE.BoxGeometry(1.42, 1.42, 1.42);
    const oreMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.5,
      metalness: 0.4,
    });
    const oreMesh = new THREE.Mesh(oreGeo, oreMat);
    oreMesh.castShadow = true;
    oreMesh.receiveShadow = true;
    oreGroup.add(oreMesh);

    const crackTextures = [0, 1, 2, 3, 4, 5].map((stage) => createCrackTexture(stage));
    const crackGeo = new THREE.BoxGeometry(1.435, 1.435, 1.435);
    const crackMat = new THREE.MeshBasicMaterial({
      map: crackTextures[0],
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const crackMesh = new THREE.Mesh(crackGeo, crackMat);
    oreGroup.add(crackMesh);

    const pickaxePivot = new THREE.Group();
    pickaxePivot.position.set(1.55, 1.85, 0.95);
    pickaxePivot.rotation.set(0.2, -0.55, 0.35);
    scene.add(pickaxePivot);

    const skinRoot = new THREE.Group();
    skinRoot.position.set(-2.35, 0, -0.45);
    skinRoot.rotation.y = 0.55;
    scene.add(skinRoot);

    const shardGeo = new THREE.BoxGeometry(1, 1, 1);
    const shards: Shard[] = [];
    for (let i = 0; i < 64; i++) {
      const sMat = new THREE.MeshStandardMaterial({
        color: '#888888',
        roughness: 0.55,
        metalness: 0.35,
      });
      const mesh = new THREE.Mesh(shardGeo, sMat);
      mesh.visible = false;
      mesh.castShadow = !isSoftwareGl;
      scene.add(mesh);
      shards.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 1,
        active: false,
      });
    }

    const moteCount = 42;
    const moteGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const moteMat = new THREE.MeshBasicMaterial({ color: initZone.glowHex });
    const motesMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    motesMesh.frustumCulled = false;
    scene.add(motesMesh);

    const motesData = Array.from({ length: moteCount }, () => ({
      x: (Math.random() - 0.5) * 11,
      y: 0.4 + Math.random() * 5.2,
      z: (Math.random() - 0.5) * 11,
      speed: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    sceneHandlesRef.current = {
      scene,
      camera,
      controls,
      renderer,
      maxAnisotropy,
      keyLight,
      hemiLight,
      zonePointLight,
      oreGroup,
      oreMesh,
      crackMesh,
      crackTextures,
      pedestalRoot,
      envRoot,
      pickaxePivot,
      skinRoot,
      shards,
      motesMesh,
      motesData,
      lastZone: null,
      lastOre: null,
      lastBlocksBroken: stateRef.current.blocksBroken,
      lastExternalStrikeSeq: stateRef.current.externalStrikeSeq,
      lastResetCameraSeq: stateRef.current.resetCameraSeq,
      lastOrbitMode: stateRef.current.cameraOrbitMode,
      lastPickaxe: 0,
      lastSkin: undefined,
      lastCrackStage: 0,
      swingAnim: 0,
      hitRecoil: 0,
      holdActive: false,
      lastStrikeAt: 0,
      cheerTimer: 0,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    const onContextMenu = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    // Track active touch count so 2-finger pinch/orbit never triggers unintended strikes
    const activePointers = new Set<number>();

    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.isModalOpen) return;
      activePointers.add(e.pointerId);

      // Multi-touch (2+ fingers) -> cancel hold mining so OrbitControls handles pinch/rotate cleanly
      if (activePointers.size >= 2) {
        if (sceneHandlesRef.current) sceneHandlesRef.current.holdActive = false;
        return;
      }

      // If user explicitly enabled 3D camera orbit mode (or held Shift or right-clicked), let OrbitControls rotate
      if (stateRef.current.cameraOrbitMode) return;
      if (e.pointerType === 'mouse' && (e.button !== 0 || e.shiftKey)) return;

      // In Mining Mode: tapping or holding ANYWHERE on the 3D arena immediately swings & continues on hold!
      if (sceneHandlesRef.current) {
        sceneHandlesRef.current.holdActive = true;
      }
      triggerStrike();
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0 && sceneHandlesRef.current) {
        sceneHandlesRef.current.holdActive = false;
      }
    };

    const onWindowBlur = () => {
      activePointers.clear();
      if (sceneHandlesRef.current) {
        sceneHandlesRef.current.holdActive = false;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current.isModalOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyF') {
        e.preventDefault();
        if (sceneHandlesRef.current) {
          sceneHandlesRef.current.holdActive = true;
        }
        triggerStrike();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyF') {
        if (sceneHandlesRef.current) {
          sceneHandlesRef.current.holdActive = false;
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUpOrCancel);
    window.addEventListener('pointercancel', onPointerUpOrCancel);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const pose = getDefaultCameraPose(w, h);
      camera.fov = pose.fov;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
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
      const dt = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();
      const h = sceneHandlesRef.current;

      if (h) {
        const s = stateRef.current;

        if (h.lastOrbitMode !== s.cameraOrbitMode) {
          h.lastOrbitMode = s.cameraOrbitMode;
          applyControlsMode(s.cameraOrbitMode);
          if (s.cameraOrbitMode) h.holdActive = false;
        }

        if (h.lastResetCameraSeq !== s.resetCameraSeq) {
          h.lastResetCameraSeq = s.resetCameraSeq;
          const w = container?.clientWidth || window.innerWidth;
          const ht = container?.clientHeight || window.innerHeight;
          const pose = getDefaultCameraPose(w, ht);
          camera.fov = pose.fov;
          camera.updateProjectionMatrix();
          camera.position.copy(pose.position);
          controls.target.copy(pose.target);
          controls.update();
        }

        // Continuous mining while pointer/key OR HUD Strike button is held down
        if ((h.holdActive || s.externalHoldActive) && !s.isModalOpen) {
          const now = performance.now();
          if (now - h.lastStrikeAt >= s.swingIntervalMs) {
            triggerStrike();
          }
        }

        // 1. Update Zone if changed
        if (h.lastZone !== s.zoneId) {
          h.lastZone = s.zoneId;
          const z = ZONES[s.zoneId];
          scene.background = new THREE.Color(z.skyHex);
          (scene.fog as THREE.FogExp2).color.set(z.fogHex);
          h.keyLight.color.set(z.keyLightHex);
          h.hemiLight.color.set(z.hemiSkyHex);
          h.hemiLight.groundColor.set(z.hemiGroundHex);
          h.zonePointLight.color.set(z.glowHex);
          (h.motesMesh.material as THREE.MeshBasicMaterial).color.set(z.glowHex);

          while (h.pedestalRoot.children.length > 0) {
            const c = h.pedestalRoot.children[0];
            h.pedestalRoot.remove(c);
            disposeObject3D(c);
          }
          h.pedestalRoot.add(buildPedestalGroup(s.zoneId, h.maxAnisotropy));

          while (h.envRoot.children.length > 0) {
            const c = h.envRoot.children[0];
            h.envRoot.remove(c);
            disposeObject3D(c);
          }
          h.envRoot.add(buildZoneEnvironment(s.zoneId));
        }

        // 2. Update Ore Texture if changed & trigger break burst if blocksBroken increased
        if (h.lastBlocksBroken !== s.blocksBroken) {
          const brokenOre = h.lastOre || s.oreId;
          h.lastBlocksBroken = s.blocksBroken;
          spawnShards(28, 1.4, brokenOre);
          h.cheerTimer = 0.75;
        }
        if (h.lastExternalStrikeSeq !== s.externalStrikeSeq) {
          h.lastExternalStrikeSeq = s.externalStrikeSeq;
          h.swingAnim = 1.0;
          h.hitRecoil = 1.0;
          spawnShards(7, 0.85, s.oreId);
        }
        if (h.lastOre !== s.oreId) {
          h.lastOre = s.oreId;
          const oreDef = ORES[s.oreId];
          const { map, emissiveMap } = createOreTextures(oreDef, h.maxAnisotropy);
          const mat = h.oreMesh.material as THREE.MeshStandardMaterial;
          mat.map?.dispose();
          mat.emissiveMap?.dispose();
          mat.map = map;
          mat.emissiveMap = emissiveMap;
          mat.emissive.set(oreDef.emissiveColor || '#000000');
          mat.emissiveIntensity = oreDef.emissiveIntensity ?? 0;
          mat.metalness = oreDef.metalness;
          mat.roughness = oreDef.roughness;
          mat.needsUpdate = true;
        }

        // 3. Update Cracks smoothly
        const ratio = s.oreMaxHp > 0 ? Math.max(0, s.oreHp / s.oreMaxHp) : 1;
        const damageFrac = 1 - ratio;
        const stage =
          damageFrac <= 0.02
            ? 0
            : damageFrac < 0.25
              ? 1
              : damageFrac < 0.5
                ? 2
                : damageFrac < 0.75
                  ? 3
                  : damageFrac < 0.9
                    ? 4
                    : 5;
        if (h.lastCrackStage !== stage) {
          h.lastCrackStage = stage;
          const cMat = h.crackMesh.material as THREE.MeshBasicMaterial;
          cMat.map = h.crackTextures[stage];
          cMat.needsUpdate = true;
        }

        // 4. Update Pickaxe Model if level changed
        if (h.lastPickaxe !== s.pickaxeLevel) {
          h.lastPickaxe = s.pickaxeLevel;
          while (h.pickaxePivot.children.length > 0) {
            const c = h.pickaxePivot.children[0];
            h.pickaxePivot.remove(c);
            disposeObject3D(c);
          }
          h.pickaxePivot.add(buildPickaxeGroup(s.pickaxeLevel));
        }

        // 5. Update 3D Companion Skin if changed
        if (h.lastSkin !== s.equippedSkin) {
          h.lastSkin = s.equippedSkin;
          while (h.skinRoot.children.length > 0) {
            const c = h.skinRoot.children[0];
            h.skinRoot.remove(c);
            disposeObject3D(c);
          }
          if (s.equippedSkin) {
            h.skinRoot.add(buildSkinCompanionGroup(s.equippedSkin));
          }
        }

        // 6. Animate Ore Cube
        h.hitRecoil = THREE.MathUtils.damp(h.hitRecoil, 0, 14, dt);
        const recoilScale = 1 - h.hitRecoil * 0.14;
        h.oreGroup.scale.set(
          1 + h.hitRecoil * 0.08,
          recoilScale,
          1 + h.hitRecoil * 0.08
        );
        h.oreGroup.rotation.y += dt * 0.58;
        h.oreGroup.position.y = 2.05 + Math.sin(elapsed * 2.1) * 0.08;
        h.oreGroup.position.x = Math.sin(elapsed * 48) * h.hitRecoil * 0.06;

        // 7. Animate Pickaxe Swing
        h.swingAnim = THREE.MathUtils.damp(h.swingAnim, 0, 16, dt);
        const swingCurve = Math.sin(h.swingAnim * Math.PI);
        h.pickaxePivot.rotation.x = 0.25 - swingCurve * 1.15;
        h.pickaxePivot.rotation.z = 0.32 + swingCurve * 0.45;
        h.pickaxePivot.position.x = 1.55 - swingCurve * 0.58;
        h.pickaxePivot.position.y = 1.85 + Math.sin(elapsed * 2.6) * 0.04 - swingCurve * 0.15;
        h.pickaxePivot.position.z = 0.95 - swingCurve * 0.42;

        // 8. Animate 3D Skin Companion
        if (h.cheerTimer > 0) h.cheerTimer = Math.max(0, h.cheerTimer - dt);
        const skinModel = h.skinRoot.children[0];
        if (skinModel) {
          if (skinModel.userData.isDragon) {
            const hoverOffset = Math.sin(elapsed * 2.8) * 0.22 + 0.45;
            skinModel.position.y = hoverOffset;
            const flap = Math.sin(elapsed * 7.2) * 0.58;
            const lw = skinModel.userData.leftWing as THREE.Group | undefined;
            const rw = skinModel.userData.rightWing as THREE.Group | undefined;
            if (lw) lw.rotation.z = flap;
            if (rw) rw.rotation.z = -flap;
          } else {
            const cheer = h.cheerTimer > 0 ? Math.sin(elapsed * 16) * 0.45 + 0.65 : 0;
            const la = skinModel.userData.leftArm as THREE.Mesh | undefined;
            const ra = skinModel.userData.rightArm as THREE.Mesh | undefined;
            if (la) la.rotation.x = Math.sin(elapsed * 2.5) * 0.1 - cheer;
            if (ra) ra.rotation.x = -Math.sin(elapsed * 2.5) * 0.1 - cheer;
            skinModel.position.y = Math.abs(Math.sin(elapsed * 2.2)) * 0.05;
          }
        }

        // 9. Update Shard Physics
        for (let i = 0; i < h.shards.length; i++) {
          const sh = h.shards[i];
          if (!sh.active) continue;
          sh.life += dt;
          if (sh.life >= sh.maxLife) {
            sh.active = false;
            sh.mesh.visible = false;
            continue;
          }
          sh.vy -= 19 * dt;
          sh.mesh.position.x += sh.vx * dt;
          sh.mesh.position.y += sh.vy * dt;
          sh.mesh.position.z += sh.vz * dt;
          sh.mesh.rotation.x += sh.rx * dt;
          sh.mesh.rotation.y += sh.ry * dt;

          const floorY =
            Math.abs(sh.mesh.position.x) < 1.3 && Math.abs(sh.mesh.position.z) < 1.3 ? 0.94 : 0.06;
          if (sh.mesh.position.y < floorY) {
            sh.mesh.position.y = floorY;
            sh.vy = Math.abs(sh.vy) * 0.42;
            sh.vx *= 0.78;
            sh.vz *= 0.78;
          }

          const fade = 1 - sh.life / sh.maxLife;
          sh.mesh.scale.setScalar((0.09 + (i % 3) * 0.03) * Math.max(0.1, fade));
        }

        // 10. Update Floating Zone Motes
        for (let i = 0; i < h.motesData.length; i++) {
          const m = h.motesData[i];
          m.y += m.speed * dt;
          if (m.y > 5.8) m.y = 0.2;
          _vec3.set(
            m.x + Math.sin(elapsed * 0.9 + m.phase) * 0.18,
            m.y,
            m.z + Math.cos(elapsed * 0.8 + m.phase) * 0.18
          );
          _scaleVec.setScalar(0.8 + Math.sin(elapsed * 2 + m.phase) * 0.3);
          _mat4.compose(_vec3, _quat, _scaleVec);
          h.motesMesh.setMatrixAt(i, _mat4);
        }
        h.motesMesh.instanceMatrix.needsUpdate = true;

        controls.update();
      }

      renderer.render(scene, camera);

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
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      envTex.dispose();
      crackTextures.forEach((t) => t.dispose());
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-[#0e1014]">
      <div
        ref={mountRef}
        className={`w-full h-full touch-none ${
          cameraOrbitMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        }`}
        aria-label="ساحة التعدين ثلاثية الأبعاد - اضغط أو استمر بالضغط للتكسير"
      />

      {/* Screen-space floating damage & reward labels */}
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
        {floatingHits.map((hit) => (
          <div
            key={hit.id}
            style={{ left: `${hit.x}px`, top: `${hit.y}px`, color: hit.color }}
            className="animate-hit-text absolute font-bold drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] whitespace-nowrap text-center"
          >
            <div className={`${hit.isBreak ? 'text-xl' : hit.isCrit ? 'text-lg' : 'text-sm'} font-mono-num`}>
              {hit.text}
            </div>
            {hit.subtext && (
              <div className="text-xs font-semibold text-gray-100 mt-0.5">{hit.subtext}</div>
            )}
          </div>
        ))}
      </div>

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#131314]/95 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/10 bg-[#1b1c1f] p-6">
            <h3 className="text-lg font-bold text-white mb-2">تم إيقاف العرض ثلاثي الأبعاد مؤقتاً</h3>
            <p className="text-sm text-gray-400">جاري استعادة سياق WebGL تلقائياً...</p>
          </div>
        </div>
      )}
    </div>
  );
};
