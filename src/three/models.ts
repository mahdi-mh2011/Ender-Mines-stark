import * as THREE from 'three';
import { PICKAXES, ZONES } from '../data/gameConfig';
import { SkinId, ZoneId } from '../types/game';
import {
  createContactShadowTexture,
  createPedestalTopTexture,
  createSkinFaceTexture,
} from './textures';

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.emissiveMap?.dispose();
        m.dispose();
      });
    }
  });
}

export function buildPedestalGroup(zoneId: ZoneId, maxAnisotropy: number): THREE.Group {
  const zone = ZONES[zoneId];
  const group = new THREE.Group();

  // Contact shadow disc directly on floor
  const shadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.01;
  group.add(shadowPlane);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#1b1c20',
    roughness: 0.85,
    metalness: 0.15,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: '#2a2c34',
    roughness: 0.45,
    metalness: 0.65,
  });

  const runeGlowMat = new THREE.MeshStandardMaterial({
    color: zone.accentHex,
    emissive: zone.accentHex,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.4,
  });

  // Base slab
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.34, 3.4), stoneMat);
  base.position.y = 0.17;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  // Mid plinth
  const mid = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 2.6), trimMat);
  mid.position.y = 0.5;
  mid.receiveShadow = true;
  mid.castShadow = true;
  group.add(mid);

  // Glowing rim strip
  const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.07, 2.66), runeGlowMat);
  glowStrip.position.y = 0.68;
  group.add(glowStrip);

  // Top rune plate
  const topTex = createPedestalTopTexture(zone, maxAnisotropy);
  const topPlateMat = new THREE.MeshStandardMaterial({
    map: topTex,
    roughness: 0.55,
    metalness: 0.3,
  });
  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.2, 2.35), topPlateMat);
  topPlate.position.y = 0.8;
  topPlate.receiveShadow = true;
  topPlate.castShadow = true;
  group.add(topPlate);

  // 4 corner obsidian bollards
  const corners = [
    [-1.4, -1.4],
    [1.4, -1.4],
    [-1.4, 1.4],
    [1.4, 1.4],
  ];
  corners.forEach(([cx, cz]) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.32), trimMat);
    pillar.position.set(cx, 0.48, cz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.2), runeGlowMat);
    cap.position.set(cx, 0.84, cz);
    group.add(cap);
  });

  return group;
}

export function buildPickaxeGroup(level: number): THREE.Group {
  const def = PICKAXES[THREE.MathUtils.clamp(level - 1, 0, PICKAXES.length - 1)];
  const group = new THREE.Group();

  const handleMat = new THREE.MeshStandardMaterial({
    color: def.handleColor,
    roughness: 0.82,
    metalness: 0.12,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: def.headColor,
    roughness: def.roughness,
    metalness: def.metalness,
    emissive: def.emissiveColor,
    emissiveIntensity: def.emissiveIntensity * 0.6,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: Math.max(0.08, def.roughness - 0.12),
    metalness: Math.min(0.96, def.metalness + 0.12),
    emissive: def.emissiveColor,
    emissiveIntensity: def.emissiveIntensity,
  });

  // Pivot is at bottom of handle (0,0,0)
  // 1. Pommel
  const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.18), accentMat);
  pommel.position.y = 0.08;
  pommel.castShadow = true;
  group.add(pommel);

  // 2. Shaft
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.48, 0.13), handleMat);
  shaft.position.y = 0.88;
  shaft.castShadow = true;
  group.add(shaft);

  // 3. Collar / Socket
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), accentMat);
  collar.position.y = 1.62;
  collar.castShadow = true;
  group.add(collar);

  // 4. Central crown block
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.18), headMat);
  crown.position.y = 1.64;
  crown.castShadow = true;
  group.add(crown);

  // 5. Stepped Voxel Blades (Forward -Z and Backward +Z for classic voxel pickaxe silhouette)
  const bladeSegments = [
    { z: -0.28, y: 1.59, w: 0.16, h: 0.2, d: 0.24, mat: headMat },
    { z: -0.48, y: 1.49, w: 0.14, h: 0.18, d: 0.22, mat: headMat },
    { z: -0.66, y: 1.35, w: 0.11, h: 0.16, d: 0.2, mat: accentMat },
    { z: 0.28, y: 1.59, w: 0.16, h: 0.2, d: 0.24, mat: headMat },
    { z: 0.48, y: 1.49, w: 0.14, h: 0.18, d: 0.22, mat: headMat },
    { z: 0.66, y: 1.35, w: 0.11, h: 0.16, d: 0.2, mat: accentMat },
  ];

  bladeSegments.forEach((seg) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(seg.w, seg.h, seg.d), seg.mat);
    mesh.position.set(0, seg.y, seg.z);
    mesh.castShadow = true;
    group.add(mesh);
  });

  // 6. Central energy gem for tier 4+
  if (level >= 4) {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({
        color: def.accentColor,
        emissive: def.emissiveColor !== '#000000' ? def.emissiveColor : def.accentColor,
        emissiveIntensity: 1.25,
        roughness: 0.1,
        metalness: 0.3,
      })
    );
    gem.position.set(0, 1.64, 0);
    gem.scale.set(1.25, 1, 1);
    group.add(gem);
  }

  return group;
}

export function buildSkinCompanionGroup(skinId: SkinId): THREE.Group {
  const group = new THREE.Group();
  const faceTex = createSkinFaceTexture(skinId);

  if (skinId === 'dragon') {
    const scaleMat = new THREE.MeshStandardMaterial({
      color: '#18181f',
      roughness: 0.45,
      metalness: 0.55,
    });
    const wingMembraneMat = new THREE.MeshStandardMaterial({
      color: '#2e1065',
      emissive: '#581c87',
      emissiveIntensity: 0.35,
      roughness: 0.5,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const spineMat = new THREE.MeshStandardMaterial({
      color: '#a855f7',
      emissive: '#9333ea',
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.6,
    });

    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.45 });

    // Body
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.56, 1.15), scaleMat);
    torso.position.set(0, 1.25, 0);
    torso.castShadow = true;
    group.add(torso);

    // Glowing dorsal spikes
    for (let i = 0; i < 3; i++) {
      const spike = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.16), spineMat);
      spike.position.set(0, 1.6, -0.35 + i * 0.35);
      group.add(spike);
    }

    // Neck + Head
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.45), scaleMat);
    neck.position.set(0, 1.52, 0.68);
    neck.castShadow = true;
    group.add(neck);

    const headMats = [scaleMat, scaleMat, scaleMat, scaleMat, faceMat, scaleMat];
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.56), headMats);
    head.position.set(0, 1.68, 1.02);
    head.castShadow = true;
    group.add(head);

    // Snout & horns
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.32), scaleMat);
    snout.position.set(0, 1.55, 1.38);
    group.add(snout);

    [-0.18, 0.18].forEach((hx) => {
      const horn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.14), spineMat);
      horn.position.set(hx, 2.02, 0.92);
      group.add(horn);
    });

    // Tail
    const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.65), scaleMat);
    tail1.position.set(0, 1.18, -0.82);
    group.add(tail1);

    // Articulated Flapping Wings
    const leftWing = new THREE.Group();
    leftWing.position.set(-0.36, 1.48, 0.05);
    const lwArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.12), scaleMat);
    lwArm.position.set(-0.48, 0, 0);
    leftWing.add(lwArm);
    const lwPanel = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.03, 0.72), wingMembraneMat);
    lwPanel.position.set(-0.56, -0.02, -0.32);
    leftWing.add(lwPanel);
    group.add(leftWing);

    const rightWing = new THREE.Group();
    rightWing.position.set(0.36, 1.48, 0.05);
    const rwArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.12), scaleMat);
    rwArm.position.set(0.48, 0, 0);
    rightWing.add(rwArm);
    const rwPanel = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.03, 0.72), wingMembraneMat);
    rwPanel.position.set(0.56, -0.02, -0.32);
    rightWing.add(rwPanel);
    group.add(rightWing);

    group.userData.leftWing = leftWing;
    group.userData.rightWing = rightWing;
    group.userData.isDragon = true;
    return group;
  }

  // Humanoid / Enderman proportions
  const isEnderman = skinId === 'enderman';
  const isVillager = skinId === 'villager';

  const skinToneMat = new THREE.MeshStandardMaterial({
    color: isEnderman ? '#111116' : isVillager ? '#c88d65' : '#d39f79',
    roughness: 0.7,
    metalness: 0.05,
  });

  const shirtMat = new THREE.MeshStandardMaterial({
    color: isEnderman ? '#17171f' : isVillager ? '#6b4226' : '#0284c7',
    roughness: isEnderman ? 0.45 : 0.75,
    metalness: isEnderman ? 0.3 : 0.05,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: isEnderman ? '#09090d' : isVillager ? '#442b19' : '#312e81',
    roughness: 0.8,
  });

  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.55,
    emissive: isEnderman ? '#a855f7' : '#000000',
    emissiveIntensity: isEnderman ? 0.45 : 0,
  });

  const legH = isEnderman ? 1.05 : 0.68;
  const torsoH = isEnderman ? 0.82 : 0.72;
  const limbW = isEnderman ? 0.16 : 0.24;

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(limbW, legH, limbW), pantsMat);
  leftLeg.position.set(-limbW * 0.65, legH / 2, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(limbW, legH, limbW), pantsMat);
  rightLeg.position.set(limbW * 0.65, legH / 2, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  // Torso
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(limbW * 2.2, torsoH, limbW * 1.15),
    shirtMat
  );
  torso.position.set(0, legH + torsoH / 2, 0);
  torso.castShadow = true;
  group.add(torso);

  // Villager emerald sash
  if (isVillager) {
    const sash = new THREE.Mesh(
      new THREE.BoxGeometry(limbW * 2.3, 0.14, limbW * 1.24),
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 0.4,
        roughness: 0.3,
      })
    );
    sash.position.set(0, legH + torsoH * 0.35, 0);
    group.add(sash);
  }

  // Arms
  const armH = isEnderman ? 1.05 : 0.68;
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(limbW * 0.9, armH, limbW * 0.9), isVillager ? shirtMat : skinToneMat);
  leftArm.position.set(-limbW * 1.65, legH + torsoH - armH / 2, 0);
  leftArm.castShadow = true;
  group.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(limbW * 0.9, armH, limbW * 0.9), isVillager ? shirtMat : skinToneMat);
  rightArm.position.set(limbW * 1.65, legH + torsoH - armH / 2, 0);
  rightArm.castShadow = true;
  group.add(rightArm);

  // Head
  const headSize = isVillager ? 0.56 : 0.52;
  const headHeight = isVillager ? 0.62 : 0.52;
  const headMats = [skinToneMat, skinToneMat, skinToneMat, skinToneMat, faceMat, skinToneMat];
  const head = new THREE.Mesh(new THREE.BoxGeometry(headSize, headHeight, headSize), headMats);
  head.position.set(0, legH + torsoH + headHeight / 2, 0);
  head.castShadow = true;
  group.add(head);

  // Villager nose
  if (isVillager) {
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), skinToneMat);
    nose.position.set(0, legH + torsoH + 0.18, headSize / 2 + 0.06);
    group.add(nose);
  }

  group.userData.leftArm = leftArm;
  group.userData.rightArm = rightArm;
  group.userData.head = head;
  return group;
}

export function buildZoneEnvironment(zoneId: ZoneId): THREE.Group {
  const zone = ZONES[zoneId];
  const envGroup = new THREE.Group();

  // Floor terrain disc extending into horizon fog
  const groundMat = new THREE.MeshStandardMaterial({
    color: zoneId === 'surface' ? '#161a18' : zoneId === 'cavern' ? '#111822' : '#140f1d',
    roughness: 0.95,
    metalness: 0.08,
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(36, 48), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  envGroup.add(ground);

  // Perimeter stone/crystal/obsidian spires (outdoor natural framing)
  const pillarMat = new THREE.MeshStandardMaterial({
    color: zoneId === 'surface' ? '#272a28' : zoneId === 'cavern' ? '#1c2536' : '#1a1129',
    roughness: 0.8,
    metalness: 0.22,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: zone.accentHex,
    emissive: zone.accentHex,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.35,
  });

  const spireAngles = [0.4, 1.15, 2.0, 2.85, 3.6, 4.35, 5.1, 5.8];
  spireAngles.forEach((angle, idx) => {
    const dist = 7.2 + (idx % 3) * 1.8;
    const h = 2.6 + (idx % 4) * 1.35;
    const w = 0.75 + (idx % 2) * 0.45;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;

    const spire = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), pillarMat);
    spire.position.set(px, h / 2, pz);
    spire.rotation.y = angle * 0.7;
    spire.castShadow = true;
    spire.receiveShadow = true;
    envGroup.add(spire);

    // Glowing crystal tip or torch
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.35, w * 0.55), crystalMat);
    cap.position.set(px, h + 0.18, pz);
    cap.rotation.y = angle * 0.7;
    envGroup.add(cap);
  });

  return envGroup;
}
