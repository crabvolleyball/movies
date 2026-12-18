import * as THREE from 'three';
import type { BookcaseSpec, LibraryDimensions } from '../lib/collection';
import {
  createBookcasePlaqueTexture,
  createContactShadowTexture,
  createHardwoodFloorTextures,
  createPersianRugTexture,
} from './dvdTextures';

export interface CozyNookResources {
  nookGroup: THREE.Group;
  dispose: () => void;
}

export function buildCozyBookNookEnvironment(
  dimensions: LibraryDimensions,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): CozyNookResources {
  const nookGroup = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const floorY = dimensions.floorY;

  // 1. Warm Hardwood Plank Floor
  const floorTex = createHardwoodFloorTextures(maxAnisotropy);
  texs.push(floorTex.map, floorTex.roughnessMap);

  const floorGeo = new THREE.PlaneGeometry(36, 36);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.85,
    metalness: 0.04,
    envMapIntensity: 0.35,
  });
  geos.push(floorGeo);
  mats.push(floorMat);

  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = floorY;
  floorMesh.receiveShadow = !isSoftwareGl;
  nookGroup.add(floorMesh);

  // 2. Woven Persian Library Rug centered in the nook
  const rugTex = createPersianRugTexture(maxAnisotropy);
  texs.push(rugTex);
  const rugGeo = new THREE.BoxGeometry(5.6, 0.022, 3.8);
  const rugMat = new THREE.MeshStandardMaterial({
    map: rugTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  geos.push(rugGeo);
  mats.push(rugMat);

  const rugMesh = new THREE.Mesh(rugGeo, rugMat);
  rugMesh.position.set(0, floorY + 0.012, 0.5);
  rugMesh.receiveShadow = !isSoftwareGl;
  nookGroup.add(rugMesh);

  // 3. Curved Library Alcove Wall & Wainscoting behind the bookcases
  const wallRadius = dimensions.arcRadius + 0.55;
  const wallHeight = dimensions.cabinetHeight + 5.5;
  const wallGeo = new THREE.CylinderGeometry(
    wallRadius,
    wallRadius,
    wallHeight,
    40,
    1,
    true,
    Math.PI * 0.45,
    Math.PI * 1.1
  );
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x261d17,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.BackSide,
    envMapIntensity: 0.25,
  });
  geos.push(wallGeo);
  mats.push(wallMat);

  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.position.set(0, floorY + wallHeight / 2, dimensions.pivotZ);
  nookGroup.add(wallMesh);

  // Warm Wainscot Trim Band & Baseboard along the alcove curve
  const wainscotRadius = wallRadius - 0.03;
  const wainscotGeo = new THREE.CylinderGeometry(
    wainscotRadius,
    wainscotRadius,
    1.15,
    40,
    1,
    true,
    Math.PI * 0.52,
    Math.PI * 0.96
  );
  const wainscotMat = new THREE.MeshStandardMaterial({
    color: 0x332218,
    roughness: 0.72,
    metalness: 0.05,
    side: THREE.BackSide,
    envMapIntensity: 0.4,
  });
  geos.push(wainscotGeo);
  mats.push(wainscotMat);

  const wainscotMesh = new THREE.Mesh(wainscotGeo, wainscotMat);
  wainscotMesh.position.set(0, floorY + 0.575, dimensions.pivotZ);
  nookGroup.add(wainscotMesh);

  // 4. Shared Materials for Cozy Reading Corner Furniture
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x6f3923,
    roughness: 0.64,
    metalness: 0.05,
    envMapIntensity: 0.42,
  });
  const velvetPillowMat = new THREE.MeshStandardMaterial({
    color: 0xc27b32,
    roughness: 0.85,
    metalness: 0.02,
  });
  const darkWalnutMat = new THREE.MeshStandardMaterial({
    color: 0x2f1e14,
    roughness: 0.62,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89548,
    roughness: 0.25,
    metalness: 0.88,
  });
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: 0xf4deb8,
    emissive: new THREE.Color(0xe6953a),
    emissiveIntensity: 0.55,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const mugMat = new THREE.MeshStandardMaterial({
    color: 0xe9e1d4,
    roughness: 0.24,
    metalness: 0.04,
  });
  mats.push(leatherMat, velvetPillowMat, darkWalnutMat, brassMat, lampShadeMat, mugMat);

  // 5. Cozy Wingback Reading Armchair (6-part composite group, tucked left-front of the rug)
  const armchairGroup = new THREE.Group();
  armchairGroup.position.set(-4.35, floorY, 1.55);
  armchairGroup.rotation.y = 0.68;

  const legGeo = new THREE.CylinderGeometry(0.036, 0.022, 0.24, 10);
  const apronGeo = new THREE.BoxGeometry(0.92, 0.18, 0.86);
  const seatGeo = new THREE.BoxGeometry(0.82, 0.18, 0.78);
  const backGeo = new THREE.BoxGeometry(0.92, 0.86, 0.2);
  const armGeo = new THREE.BoxGeometry(0.16, 0.34, 0.78);
  const wingGeo = new THREE.BoxGeometry(0.12, 0.48, 0.28);
  const pillowGeo = new THREE.BoxGeometry(0.42, 0.32, 0.14);
  geos.push(legGeo, apronGeo, seatGeo, backGeo, armGeo, wingGeo, pillowGeo);

  const legOffsets = [
    [-0.38, 0.12, 0.35],
    [0.38, 0.12, 0.35],
    [-0.38, 0.12, -0.35],
    [0.38, 0.12, -0.35],
  ];
  for (const [lx, ly, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, darkWalnutMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = !isSoftwareGl;
    armchairGroup.add(leg);
  }

  const apron = new THREE.Mesh(apronGeo, leatherMat);
  apron.position.set(0, 0.31, 0);
  apron.castShadow = !isSoftwareGl;
  armchairGroup.add(apron);

  const seatCushion = new THREE.Mesh(seatGeo, leatherMat);
  seatCushion.position.set(0, 0.47, 0.04);
  seatCushion.castShadow = !isSoftwareGl;
  armchairGroup.add(seatCushion);

  const backrest = new THREE.Mesh(backGeo, leatherMat);
  backrest.position.set(0, 0.82, -0.33);
  backrest.rotation.x = -0.14;
  backrest.castShadow = !isSoftwareGl;
  armchairGroup.add(backrest);

  const leftArm = new THREE.Mesh(armGeo, leatherMat);
  leftArm.position.set(-0.41, 0.56, 0);
  armchairGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, leatherMat);
  rightArm.position.set(0.41, 0.56, 0);
  armchairGroup.add(rightArm);

  const leftWing = new THREE.Mesh(wingGeo, leatherMat);
  leftWing.position.set(-0.42, 0.96, -0.2);
  leftWing.rotation.y = 0.25;
  armchairGroup.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, leatherMat);
  rightWing.position.set(0.42, 0.96, -0.2);
  rightWing.rotation.y = -0.25;
  armchairGroup.add(rightWing);

  const throwPillow = new THREE.Mesh(pillowGeo, velvetPillowMat);
  throwPillow.position.set(0.06, 0.68, -0.14);
  throwPillow.rotation.set(-0.32, 0, -0.08);
  armchairGroup.add(throwPillow);

  nookGroup.add(armchairGroup);

  // Matching Footrest Ottoman
  const ottomanGroup = new THREE.Group();
  ottomanGroup.position.set(-3.55, floorY, 2.25);
  ottomanGroup.rotation.y = 0.68;
  const ottoTopGeo = new THREE.BoxGeometry(0.62, 0.16, 0.48);
  const ottoLegGeo = new THREE.CylinderGeometry(0.028, 0.018, 0.2, 8);
  geos.push(ottoTopGeo, ottoLegGeo);

  const ottoTop = new THREE.Mesh(ottoTopGeo, leatherMat);
  ottoTop.position.set(0, 0.28, 0);
  ottomanGroup.add(ottoTop);

  for (const [ox, oz] of [
    [-0.24, 0.18],
    [0.24, 0.18],
    [-0.24, -0.18],
    [0.24, -0.18],
  ]) {
    const oLeg = new THREE.Mesh(ottoLegGeo, darkWalnutMat);
    oLeg.position.set(ox, 0.1, oz);
    ottomanGroup.add(oLeg);
  }
  nookGroup.add(ottomanGroup);

  // 6. Brass Goose-neck Reading Floor Lamp beside the armchair
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-5.05, floorY, 0.78);

  const lampBaseGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.05, 18);
  const lampStemGeo = new THREE.CylinderGeometry(0.022, 0.026, 1.72, 10);
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.72, 0),
    new THREE.Vector3(0.08, 1.98, 0.06),
    new THREE.Vector3(0.32, 1.96, 0.24),
    new THREE.Vector3(0.38, 1.82, 0.28),
  ]);
  const lampNeckGeo = new THREE.TubeGeometry(neckCurve, 14, 0.016, 8, false);
  const lampShadeGeo = new THREE.CylinderGeometry(0.14, 0.28, 0.26, 18, 1, true);
  const bulbGeo = new THREE.SphereGeometry(0.055, 10, 10);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffebb8 });
  geos.push(lampBaseGeo, lampStemGeo, lampNeckGeo, lampShadeGeo, bulbGeo);
  mats.push(bulbMat);

  const lampBase = new THREE.Mesh(lampBaseGeo, brassMat);
  lampBase.position.y = 0.025;
  lampGroup.add(lampBase);

  const lampStem = new THREE.Mesh(lampStemGeo, brassMat);
  lampStem.position.y = 0.86;
  lampGroup.add(lampStem);

  const lampNeck = new THREE.Mesh(lampNeckGeo, brassMat);
  lampGroup.add(lampNeck);

  const lampShade = new THREE.Mesh(lampShadeGeo, lampShadeMat);
  lampShade.position.set(0.38, 1.74, 0.28);
  lampGroup.add(lampShade);

  const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
  bulbMesh.position.set(0.38, 1.71, 0.28);
  lampGroup.add(bulbMesh);

  const lampLight = new THREE.PointLight(0xffb866, 4.5, 10.5, 1.5);
  lampLight.position.set(0.38, 1.62, 0.28);
  lampGroup.add(lampLight);

  nookGroup.add(lampGroup);

  // 7. Small Round Walnut Side Table with Coffee Mug & Stacked Cinema Books (right flank foreground)
  const tableGroup = new THREE.Group();
  tableGroup.position.set(4.35, floorY, 1.75);

  const tableTopGeo = new THREE.CylinderGeometry(0.42, 0.4, 0.045, 22);
  const tablePostGeo = new THREE.CylinderGeometry(0.045, 0.06, 0.62, 12);
  const tableFootGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.05, 18);
  const mugBodyGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.11, 14);
  const book1Geo = new THREE.BoxGeometry(0.26, 0.042, 0.19);
  const book2Geo = new THREE.BoxGeometry(0.24, 0.036, 0.17);
  const book1Mat = new THREE.MeshStandardMaterial({ color: 0x7d2922, roughness: 0.72 });
  const book2Mat = new THREE.MeshStandardMaterial({ color: 0x223c54, roughness: 0.72 });
  geos.push(tableTopGeo, tablePostGeo, tableFootGeo, mugBodyGeo, book1Geo, book2Geo);
  mats.push(book1Mat, book2Mat);

  const tableFoot = new THREE.Mesh(tableFootGeo, darkWalnutMat);
  tableFoot.position.y = 0.025;
  tableGroup.add(tableFoot);

  const tablePost = new THREE.Mesh(tablePostGeo, darkWalnutMat);
  tablePost.position.y = 0.34;
  tableGroup.add(tablePost);

  const tableTop = new THREE.Mesh(tableTopGeo, darkWalnutMat);
  tableTop.position.y = 0.66;
  tableGroup.add(tableTop);

  const book1 = new THREE.Mesh(book1Geo, book1Mat);
  book1.position.set(-0.08, 0.703, -0.04);
  book1.rotation.y = 0.22;
  tableGroup.add(book1);

  const book2 = new THREE.Mesh(book2Geo, book2Mat);
  book2.position.set(-0.07, 0.742, -0.03);
  book2.rotation.y = -0.14;
  tableGroup.add(book2);

  const mug = new THREE.Mesh(mugBodyGeo, mugMat);
  mug.position.set(0.14, 0.737, 0.1);
  tableGroup.add(mug);

  // Subtle accent lamp on side table for balanced left/right warm nook glow
  const rightLampShadeGeo = new THREE.CylinderGeometry(0.1, 0.18, 0.2, 16, 1, true);
  const rightLampBaseGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.24, 12);
  geos.push(rightLampShadeGeo, rightLampBaseGeo);
  const rightLampBase = new THREE.Mesh(rightLampBaseGeo, brassMat);
  rightLampBase.position.set(0.12, 0.8, -0.12);
  tableGroup.add(rightLampBase);

  const rightLampShade = new THREE.Mesh(rightLampShadeGeo, lampShadeMat);
  rightLampShade.position.set(0.12, 0.96, -0.12);
  tableGroup.add(rightLampShade);

  const rightLampLight = new THREE.PointLight(0xffb563, 3.0, 9.0, 1.5);
  rightLampLight.position.set(0.12, 0.92, -0.12);
  tableGroup.add(rightLampLight);

  nookGroup.add(tableGroup);

  // Contact shadow helper texture (shared across bookcases)
  const contactTex = createContactShadowTexture();
  texs.push(contactTex);

  return {
    nookGroup,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}

export interface BookcaseMeshHandle {
  bookcaseIndex: number;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  plaqueMat: THREE.MeshStandardMaterial;
  plaqueTex: THREE.CanvasTexture;
}

export function buildLibraryBookcases(
  bookcases: BookcaseSpec[],
  dimensions: LibraryDimensions,
  focusedBookcaseIndex: number | null,
  woodMat: THREE.Material,
  backPanelMat: THREE.Material,
  brassMat: THREE.Material,
  shelfLedMat: THREE.Material,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): {
  root: THREE.Group;
  handles: BookcaseMeshHandle[];
  hitMeshes: THREE.Mesh[];
  dispose: () => void;
} {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const handles: BookcaseMeshHandle[] = [];
  const hitMeshes: THREE.Mesh[] = [];

  const cabDepth = dimensions.caseDepth + 0.16;
  const sideThickness = 0.085;
  const innerWidth = dimensions.innerWidth;
  const outerWidth = dimensions.outerWidth;
  const cabHeight = dimensions.cabinetHeight;

  const sideGeo = new THREE.BoxGeometry(sideThickness, cabHeight, cabDepth);
  const plankGeo = new THREE.BoxGeometry(innerWidth, 0.052, cabDepth);
  const corniceGeo = new THREE.BoxGeometry(outerWidth + 0.08, 0.09, cabDepth + 0.06);
  const plinthGeo = new THREE.BoxGeometry(outerWidth + 0.04, 0.14, cabDepth + 0.03);
  const backGeo = new THREE.BoxGeometry(innerWidth + 0.02, cabHeight - 0.04, 0.03);
  const bracketGeo = new THREE.BoxGeometry(0.025, 0.036, cabDepth * 0.72);
  const ledGeo = new THREE.BoxGeometry(innerWidth - 0.08, 0.01, 0.016);
  const plaqueGeo = new THREE.PlaneGeometry(1.18, 0.295);
  const plaqueBackingGeo = new THREE.BoxGeometry(1.24, 0.34, 0.03);
  const hitGeo = new THREE.BoxGeometry(outerWidth + 0.06, cabHeight + 0.45, cabDepth + 0.12);

  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });

  geos.push(
    sideGeo,
    plankGeo,
    corniceGeo,
    plinthGeo,
    backGeo,
    bracketGeo,
    ledGeo,
    plaqueGeo,
    plaqueBackingGeo,
    hitGeo
  );
  mats.push(hitMat);

  const topRowY = ((dimensions.shelvesPerBookcase - 1) * dimensions.rowSpacing) / 2;

  for (const spec of bookcases) {
    const isFocused = focusedBookcaseIndex === spec.index;
    const group = new THREE.Group();
    group.position.set(spec.centerX, 0, spec.centerZ);
    group.rotation.y = spec.rotY;

    const leftWall = new THREE.Mesh(sideGeo, woodMat);
    leftWall.position.set(-outerWidth / 2 + sideThickness / 2, 0, 0);
    leftWall.castShadow = !isSoftwareGl;
    leftWall.receiveShadow = !isSoftwareGl;
    group.add(leftWall);

    const rightWall = new THREE.Mesh(sideGeo, woodMat);
    rightWall.position.set(outerWidth / 2 - sideThickness / 2, 0, 0);
    rightWall.castShadow = !isSoftwareGl;
    rightWall.receiveShadow = !isSoftwareGl;
    group.add(rightWall);

    const cornice = new THREE.Mesh(corniceGeo, woodMat);
    cornice.position.set(0, cabHeight / 2 + 0.045, 0.02);
    group.add(cornice);

    const plinth = new THREE.Mesh(plinthGeo, woodMat);
    plinth.position.set(0, -cabHeight / 2 - 0.07, 0.01);
    group.add(plinth);

    const backPanel = new THREE.Mesh(backGeo, backPanelMat);
    backPanel.position.set(0, 0, -cabDepth / 2 + 0.02);
    group.add(backPanel);

    for (let r = 0; r <= dimensions.shelvesPerBookcase; r++) {
      const shelfY =
        topRowY - r * dimensions.rowSpacing + dimensions.caseHeight / 2 + 0.075;
      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.position.set(0, shelfY, 0);
      group.add(plank);

      const leftBracket = new THREE.Mesh(bracketGeo, brassMat);
      leftBracket.position.set(-innerWidth / 2 + 0.016, shelfY - 0.04, 0.02);
      group.add(leftBracket);

      const rightBracket = new THREE.Mesh(bracketGeo, brassMat);
      rightBracket.position.set(innerWidth / 2 - 0.016, shelfY - 0.04, 0.02);
      group.add(rightBracket);

      if (r < dimensions.shelvesPerBookcase) {
        const led = new THREE.Mesh(ledGeo, shelfLedMat);
        led.position.set(0, shelfY - 0.028, cabDepth / 2 - 0.07);
        group.add(led);
      }
    }

    // Top Brass & Walnut Range Plaque ("CASE 01 · A – C")
    const plaqueBacking = new THREE.Mesh(plaqueBackingGeo, brassMat);
    plaqueBacking.position.set(0, cabHeight / 2 + 0.25, 0.05);
    group.add(plaqueBacking);

    const plaqueTex = createBookcasePlaqueTexture(
      spec.label,
      spec.rangeLabel,
      isFocused,
      maxAnisotropy
    );
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.45,
      metalness: 0.15,
      emissive: new THREE.Color(isFocused ? 0x5c3610 : 0x1c1208),
      emissiveIntensity: isFocused ? 0.55 : 0.22,
    });
    texs.push(plaqueTex);
    mats.push(plaqueMat);

    const plaqueFace = new THREE.Mesh(plaqueGeo, plaqueMat);
    plaqueFace.position.set(0, cabHeight / 2 + 0.25, 0.068);
    group.add(plaqueFace);

    // Clickable invisible bookcase hitbox
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, 0.12, 0);
    hitMesh.userData.bookcaseIndex = spec.index;
    group.add(hitMesh);
    hitMeshes.push(hitMesh);

    handles.push({
      bookcaseIndex: spec.index,
      group,
      hitMesh,
      plaqueMat,
      plaqueTex,
    });

    root.add(group);
  }

  return {
    root,
    handles,
    hitMeshes,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}
