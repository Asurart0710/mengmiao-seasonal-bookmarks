/* ============================================================================
   MENGMIAO V9 — TRUE 6-LAYER SKELETAL WIND-WAVE LIVE2D WATERCOLOR ENGINE
   - 0.00% Architectural Line Distortion: Architecture stage is 100% planar!
   - 6 Distinct Depth & Motion Planes inside Every Bookmark's Mirror-World:
     1) z = -0.72: Deep-Parallax Drifting Watercolor Sky & Clouds (sky_<key>)
     2) z = -0.44: Unobstructed Planar Architecture (scene_<key>) + Real-Time
        Swaying Dappled Canopy Shadows & Breathing Sun-Patches + Plaque Foil Glint
     3) z = -0.25: Full-Scale Midground Watercolor Canopy (sprigM_<key>) on a
        48x48 Multi-Joint Traveling Wind-Wave Mesh + 2nd-Order Spring Pendulum
     4) z = -0.145: Autonomous Gliding Courtyard Watercolor Mist & Volumetric Sunbeams
     5) z = -0.042: Lush Near-Foreground Hanging Garlands (sprigN_<key>, e.g. p3
        golden ginkgo strands / 流苏花穗 / 槐花串 / 覆雪松枝) with ~55px clean parallax!
     6) z = -0.38..+0.01: 42 Multi-Depth Wind-Gust 3D Fluttering Petals & Leaves
   ============================================================================ */
(function () {
  "use strict";

  const STENCIL_REF = 1;

  function applyPortalStencil(mat) {
    mat.stencilWrite = true;
    mat.stencilRef = STENCIL_REF;
    mat.stencilFunc = THREE.EqualStencilFunc;
    mat.stencilFail = THREE.KeepStencilOp;
    mat.stencilZFail = THREE.KeepStencilOp;
    mat.stencilZPass = THREE.KeepStencilOp;
    return mat;
  }

  // =========================================================================
  // PART 1: 6-LAYER TRUE LIVE2D MULTI-JOINT WIND-WAVE & PARALLAX RIG
  // =========================================================================
  function createLive2DPlanarStageGeometry(camDist0, rootY) {
    // 100% Geometrically Planar Recessed Stage -> maps EVERY straight line to a 100% straight line!
    const W0 = 2.375, H0 = 4.750, Yc0 = 0.475;
    const geom = new THREE.PlaneGeometry(W0, H0, 32, 64);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const v = (ly + H0 / 2) / H0;
      const zLoc = -0.33 - 0.14 * v;
      const pScale = (camDist0 - zLoc) / camDist0;
      const yBase0 = Yc0 + ly;
      pos.setXYZ(i, lx * pScale, (yBase0 + rootY) * pScale - rootY, zLoc);
    }
    geom.computeVertexNormals();
    return geom;
  }

  function createLive2DStageMaterial(sceneTex, skyTex, skyMaskTex, seasonKey) {
    const sunTints = {
      spring: new THREE.Vector3(0.94, 1.00, 0.96),
      summer: new THREE.Vector3(1.00, 0.98, 0.84),
      autumn: new THREE.Vector3(1.00, 0.90, 0.66),
      winter: new THREE.Vector3(0.90, 0.96, 1.00)
    };
    const sunTint = sunTints[seasonKey] || sunTints.spring;

    const mat = new THREE.ShaderMaterial({
      transparent: false,
      depthWrite: true,
      side: THREE.FrontSide,
      uniforms: {
        uSceneMap: { value: sceneTex },
        uSkyMap: { value: skyTex },
        uSkyMask: { value: skyMaskTex },
        uTime: { value: 0.0 },
        uPendulum: { value: new THREE.Vector2(0, 0) },
        uTilt: { value: new THREE.Vector2(0, 0) },
        uSunTint: { value: sunTint }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uSceneMap;
        uniform sampler2D uSkyMap;
        uniform sampler2D uSkyMask;
        uniform float uTime;
        uniform vec2 uPendulum;
        uniform vec2 uTilt;
        uniform vec3 uSunTint;
        varying vec2 vUv;

        void main() {
          vec4 archCol = texture2D(uSceneMap, vUv);
          float skyWeight = texture2D(uSkyMask, vUv).r;

          vec3 col = archCol.rgb;

          // 1) Deep-Parallax (z = -0.72) Autonomous Drifting Watercolor Sky & Clouds behind roof ridge!
          if (skyWeight > 0.01) {
            vec2 skyUv = vec2(
              clamp(vUv.x * 0.78 + 0.11 - uTilt.x * 0.15 + sin(uTime * 0.11) * 0.018, 0.01, 0.99),
              clamp((vUv.y - 0.36) * 1.48 + 0.04 + uTilt.y * 0.10, 0.02, 0.98)
            );
            vec3 skyBase = texture2D(uSkyMap, skyUv).rgb;
            // Gentle drifting watercolor cloud veil across the open sky
            float cloudW1 = sin(skyUv.x * 6.2 - uTime * 0.28 + sin(skyUv.y * 4.5 + uTime * 0.16) * 0.75);
            float cloudW2 = cos(skyUv.x * 11.0 - uTime * 0.42 - skyUv.y * 3.2);
            float cloudVeil = smoothstep(0.05, 0.88, cloudW1 * 0.65 + cloudW2 * 0.35) * 0.075;
            vec3 liveSky = skyBase + vec3(1.0, 0.99, 0.96) * cloudVeil;
            col = mix(col, liveSky, skyWeight * 0.92);
          }

          // 2) Live2D Swaying Dappled Tree-Canopy Shadows & Breathing Sun-Patches on Architecture & Courtyard!
          //    Synchronized with wind time AND branch pendulum swing so tree shadows genuinely breathe on the walls & tiles!
          float onArch = (1.0 - skyWeight) * smoothstep(0.22, 0.36, vUv.y) * (1.0 - smoothstep(0.86, 0.98, vUv.y));
          if (onArch > 0.01) {
            vec2 shUv = vUv + vec2(uPendulum.x * 0.020, -uPendulum.y * 0.012);
            float d1 = sin(shUv.x * 14.5 + shUv.y * 9.2 + uTime * 1.28 + sin(shUv.y * 6.0 - uTime * 0.85) * 0.9);
            float d2 = cos(shUv.x * 23.0 - shUv.y * 15.0 - uTime * 1.72);
            float dapple = (d1 * 0.62 + d2 * 0.38);
            float sunSpot = smoothstep(0.20, 0.92, dapple) * 0.078 * onArch;
            float leafShade = smoothstep(0.18, 0.90, -dapple) * 0.058 * onArch;
            col = col * (1.0 - leafShade) + uSunTint * sunSpot;
          }

          // 3) Gilded Plaque Calligraphy Foil Glint
          float isPlaqueBand = smoothstep(0.50, 0.78, vUv.y) * (1.0 - smoothstep(0.84, 0.95, vUv.y));
          float isGold = isPlaqueBand * smoothstep(0.56, 0.72, col.r) * smoothstep(0.44, 0.58, col.g) * smoothstep(0.18, 0.32, col.r - col.b);
          float sweep = exp(-pow((vUv.x - 0.5 + vUv.y * 0.3 - 0.20 + uTilt.x * 1.9 - uTilt.y * 0.9) * 5.2, 2.0));
          col += vec3(0.25, 0.20, 0.09) * isGold * sweep;

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    return applyPortalStencil(mat);
  }

  function createLive2DArticulatedBoughGeometry(dz, camDist0, rootY) {
    // High-density 48x48 mesh covering upper 1000 x 1200 px of portal (W0 = 2.375, H0 = 2.850, Yc0 = +1.425)
    // Enables silky multi-joint sinusoidal wave bending along every hanging garland & branch!
    const W0 = 2.375, H0 = 2.850, Yc0 = 1.425;
    const geom = new THREE.PlaneGeometry(W0, H0, 48, 48);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const pScale = (camDist0 - dz) / camDist0;
      const yBase0 = Yc0 + ly;
      pos.setXYZ(i, lx * pScale, (yBase0 + rootY) * pScale - rootY, dz);
    }
    geom.computeVertexNormals();
    return geom;
  }

  function createLive2DArticulatedBoughMaterial(sprigTex, swayScale, phaseOffset) {
    // True Multi-Joint Live2D Traveling Wind-Wave + 2nd-Order Rotational Pendulum Shader!
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uMap: { value: sprigTex },
        uTime: { value: 0.0 },
        uPendulum: { value: new THREE.Vector2(0, 0) },
        uTilt: { value: new THREE.Vector2(0, 0) },
        uSwayScale: { value: swayScale },
        uPhase: { value: phaseOffset || 0.0 }
      },
      vertexShader: `
        uniform float uTime;
        uniform vec2 uPendulum;
        uniform float uSwayScale;
        uniform float uPhase;
        varying vec2 vUv;
        varying float vWaveLight;

        void main() {
          vUv = uv;
          vec3 p = position;

          // Hierarchical Live2D Bone-Chain Weight:
          // - Anchored near outer top trunk corners, progressively flexible inward & downward along hanging garlands!
          float distDown = 1.0 - uv.y; // 0 at top edge -> 1 at bottom hanging tips
          float centerReach = sin(clamp(uv.x, 0.0, 1.0) * 3.14159); // 0 at outer edges -> 1 in center span
          float joint1 = clamp(distDown * 1.15 + centerReach * 0.42, 0.0, 1.25); // Primary bough joint
          float joint2 = pow(clamp(distDown * 1.22, 0.0, 1.0), 1.45);            // Hanging garland wave joint
          float tipFlutter = pow(clamp(distDown * 1.10 + centerReach * 0.35, 0.0, 1.0), 1.85); // Leaf-tip joint

          // 3-Harmonic Traveling Wind-Wave (visibly alive even when mouse is completely still!)
          // 1) Slow deep bough breathing
          float wPrimaryX = sin(uTime * 1.28 + uv.x * 2.4 + uPhase) * 0.026 * joint1;
          float wPrimaryY = cos(uTime * 1.04 + uv.x * 2.8 + uPhase) * 0.014 * joint1;

          // 2) Phase-delayed traveling wind wave propagating down hanging garlands (like p3 ginkgo strands & 流苏!)
          float strandPhase = uv.x * 5.2 + uPhase * 1.7;
          float wTravelX = sin(uTime * 2.18 - distDown * 4.6 + strandPhase) * 0.022 * joint2;
          float wTravelY = cos(uTime * 1.85 - distDown * 3.8 + strandPhase) * 0.010 * joint2;

          // 3) Delicate botanical leaf-fan / blossom-cluster flutter
          float wFlutterX = sin(uTime * 3.65 - distDown * 8.5 + uv.x * 9.0 + uPhase) * 0.0075 * tipFlutter;
          float wFlutterY = cos(uTime * 3.20 + distDown * 7.2 - uv.x * 8.0) * 0.0055 * tipFlutter;

          // 4) Interactive 2nd-Order Spring-Pendulum Rotational Arc Swing (curved pendulum motion, never stiff linear slide!)
          float pendWeight = (0.28 + 0.72 * joint1) * uSwayScale;
          float swingX = uPendulum.x * 0.115 * pendWeight;
          float sideSign = (uv.x - 0.5) * 1.6;
          float swingArcY = (-abs(swingX) * 0.24 + sideSign * swingX * 0.14 + uPendulum.y * 0.072 * pendWeight);

          float totalDx = (wPrimaryX + wTravelX + wFlutterX) * uSwayScale + swingX;
          float totalDy = (wPrimaryY + wTravelY + wFlutterY) * uSwayScale + swingArcY;

          p.x += totalDx;
          p.y += totalDy;
          // Subtle Z-breathing so overlapping midground/foreground twigs tilt organically in 3D space
          p.z += sin(uTime * 1.75 + strandPhase - distDown * 3.2) * 0.012 * joint2 * uSwayScale;

          vWaveLight = clamp(0.5 + (wTravelX + wFlutterX) * 14.0, 0.0, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform vec2 uTilt;
        varying vec2 vUv;
        varying float vWaveLight;

        void main() {
          vec4 c = texture2D(uMap, vUv);
          if (c.a < 0.015) discard;
          // Subtle Live2D sunlit leaf translucency shimmer as leaves catch the breeze & viewing angle!
          float sunCatch = (vWaveLight - 0.5) * 0.075 + uTilt.x * (vUv.x - 0.5) * 0.10;
          vec3 lit = clamp(c.rgb + c.rgb * sunCatch, 0.0, 1.0);
          gl_FragColor = vec4(lit, c.a);
        }
      `
    });
    return applyPortalStencil(mat);
  }

  function createLive2DMistAndSunbeamMaterial(seasonKey) {
    // Full-Portal (W0=2.375, H0=4.750) Gliding Courtyard Watercolor Mist Ribbons + Volumetric Tyndall Sunbeams (z = -0.145)!
    const palettes = {
      spring: { ray: new THREE.Vector3(0.86, 0.98, 0.93), mist: new THREE.Vector3(0.92, 0.97, 0.95) },
      summer: { ray: new THREE.Vector3(0.98, 0.95, 0.76), mist: new THREE.Vector3(0.90, 0.96, 0.91) },
      autumn: { ray: new THREE.Vector3(1.00, 0.86, 0.50), mist: new THREE.Vector3(0.99, 0.93, 0.84) },
      winter: { ray: new THREE.Vector3(0.86, 0.94, 1.00), mist: new THREE.Vector3(0.94, 0.97, 1.00) }
    };
    const pal = palettes[seasonKey] || palettes.spring;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0.0 },
        uTilt: { value: new THREE.Vector2(0, 0) },
        uRayCol: { value: pal.ray },
        uMistCol: { value: pal.mist }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec2 uTilt;
        uniform vec3 uRayCol;
        uniform vec3 uMistCol;
        varying vec2 vUv;

        void main() {
          // 1) Volumetric Tyndall Diagonal Sunbeams shifting with tilt & breathing with canopy leaves
          float diag = (vUv.x - 0.5) * 0.82 + (vUv.y - 0.58) * 0.54 - uTilt.x * 0.58 + uTilt.y * 0.26;
          float b1 = exp(-pow((diag + 0.15 + sin(uTime * 0.55) * 0.035) * 6.2, 2.0));
          float b2 = exp(-pow((diag - 0.19 + cos(uTime * 0.46) * 0.035) * 8.2, 2.0)) * 0.78;
          float b3 = exp(-pow((diag + 0.02 + sin(uTime * 0.82 + 1.4) * 0.04) * 12.0, 2.0)) * 0.45;
          float rayV = smoothstep(0.22, 0.52, vUv.y) * (1.0 - smoothstep(0.90, 1.0, vUv.y));
          float rayA = (b1 + b2 + b3) * rayV * 0.095;

          // 2) Horizontally Gliding Translucent Chinese Courtyard Mist Ribbons (流云庭院水汽, vUv.y = 0.22..0.60)
          float mistBand = exp(-pow((vUv.y - 0.36 - sin(vUv.x * 3.4 + uTime * 0.34) * 0.035) * 8.5, 2.0));
          float mistWave1 = sin(vUv.x * 5.2 - uTime * 0.42 + sin(vUv.y * 7.0) * 0.6) * 0.5 + 0.5;
          float mistWave2 = cos(vUv.x * 8.6 + uTime * 0.29 - vUv.y * 4.5) * 0.5 + 0.5;
          float mistA = mistBand * smoothstep(0.22, 0.88, mistWave1 * 0.62 + mistWave2 * 0.38) * 0.105;

          float totA = clamp(rayA + mistA, 0.0, 0.24);
          if (totA < 0.003) discard;
          vec3 finalCol = (uRayCol * rayA + uMistCol * mistA) / max(0.001, rayA + mistA);
          gl_FragColor = vec4(finalCol, totA);
        }
      `
    });
    return applyPortalStencil(mat);
  }

  function createFullPortalPlaneGeometry(dz, camDist0, rootY) {
    const W0 = 2.375, H0 = 4.750, Yc0 = 0.475;
    const geom = new THREE.PlaneGeometry(W0, H0, 8, 16);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const pScale = (camDist0 - dz) / camDist0;
      const yBase0 = Yc0 + ly;
      pos.setXYZ(i, lx * pScale, (yBase0 + rootY) * pScale - rootY, dz);
    }
    return geom;
  }

  function buildFourSeasonMirrorWorlds(DATA, textures, particleTexMap, camDist0, rootY) {
    const stageGeom = createLive2DPlanarStageGeometry(camDist0, rootY);
    const midBoughGeom = createLive2DArticulatedBoughGeometry(-0.25, camDist0, rootY);
    const nearBoughGeom = createLive2DArticulatedBoughGeometry(-0.042, camDist0, rootY);
    const mistRayGeom = createFullPortalPlaneGeometry(-0.145, camDist0, rootY);

    const worlds = [];

    DATA.forEach((item, idx) => {
      const wGrp = new THREE.Group();

      // 1 & 2) Deep Drifting Sky (z=-0.72) + Undistorted Planar Architecture (z=-0.44) + Swaying Dappled Leaf Shadows
      const stageMat = createLive2DStageMaterial(
        textures[`scene_${item.key}`],
        textures[`sky_${item.key}`] || textures[`scene_${item.key}`],
        textures[`sway_${item.key}`],
        item.key
      );
      const stageMesh = new THREE.Mesh(stageGeom, stageMat);
      stageMesh.renderOrder = 3.0;
      wGrp.add(stageMesh);

      // 3) Live2D Full-Scale Midground Articulated Canopy (z = -0.25)
      const midMat = createLive2DArticulatedBoughMaterial(textures[`sprigM_${item.key}`], 0.92, idx * 1.3);
      const midMesh = new THREE.Mesh(midBoughGeom, midMat);
      midMesh.renderOrder = 3.2;
      wGrp.add(midMesh);

      // 4) Live2D Gliding Courtyard Watercolor Mist & Volumetric Sunbeams (z = -0.145)
      const rayMat = createLive2DMistAndSunbeamMaterial(item.key);
      const rayMesh = new THREE.Mesh(mistRayGeom, rayMat);
      rayMesh.renderOrder = 3.32;
      wGrp.add(rayMesh);

      // 5) Live2D Near-Foreground Cascading Garlands & Close-Up Boughs (z = -0.042)
      const nearMat = createLive2DArticulatedBoughMaterial(textures[`sprigN_${item.key}`], 1.42, idx * 1.3 + 2.15);
      const nearMesh = new THREE.Mesh(nearBoughGeom, nearMat);
      nearMesh.renderOrder = 3.5;
      wGrp.add(nearMesh);

      // 6) 42 Multi-Depth Wind-Responsive 3D Fluttering Watercolor Botanical Specimens (3 distinct variants per season!)
      const pGroup = new THREE.Group();
      const pGeo = new THREE.PlaneGeometry(0.118, 0.118);
      const rawVar = particleTexMap[item.particleType];
      const texVariants = Array.isArray(rawVar) ? rawVar : [rawVar];
      const pMats = texVariants.map((tVar) =>
        applyPortalStencil(new THREE.MeshBasicMaterial({
          map: tVar,
          transparent: true,
          opacity: 0.94,
          side: THREE.DoubleSide,
          depthWrite: false
        }))
      );
      const depthSlots = [-0.38, -0.28, -0.18, -0.08, -0.015];
      for (let i = 0; i < 42; i++) {
        const pm = new THREE.Mesh(pGeo, pMats[i % pMats.length]);
        pm.renderOrder = 3.44;
        const sc = 0.72 + (i % 5) * 0.16;
        pm.scale.setScalar(sc);
        pm.position.set(
          (Math.random() - 0.5) * 1.62,
          -1.45 + Math.random() * 3.92,
          depthSlots[i % depthSlots.length]
        );
        pm.rotation.set(Math.random() * 3.14, Math.random() * 3.14, Math.random() * 3.14);
        pm.userData = {
          vy: -(0.0028 + Math.random() * 0.0044),
          vx: (Math.random() - 0.5) * 0.0032,
          rx: (Math.random() - 0.5) * 0.026,
          ry: (Math.random() - 0.5) * 0.026,
          windSens: 0.55 + (i % 5) * 0.32,
          phase: Math.random() * 6.28
        };
        pGroup.add(pm);
      }
      wGrp.add(pGroup);

      wGrp.userData = {
        innerParticles: pGroup,
        stageMat,
        midMat,
        nearMat,
        rayMat,
        pendX: 0.0,
        pendY: 0.0,
        velX: 0.0,
        velY: 0.0,
        prevTiltX: 0.0,
        prevTiltY: 0.0
      };
      wGrp.visible = idx === 0;
      worlds.push(wGrp);
    });

    return worlds;
  }

  // =========================================================================
  // PART 2: PURE SERENE MATTE OBSIDIAN BACKSIDE (p2 粗糙浮雕已彻底删去!)
  // =========================================================================
  function heightCanvasToNormalCanvas(hCv, strength) {
    const w = hCv.width, h = hCv.height;
    const nCv = document.createElement("canvas");
    nCv.width = w; nCv.height = h;
    const nCtx = nCv.getContext("2d");
    const hCtx = hCv.getContext("2d");
    if (!nCtx || !hCtx) return nCv;
    const src = hCtx.getImageData(0, 0, w, h).data;
    const dstImg = nCtx.createImageData(w, h);
    const dst = dstImg.data;

    for (let y = 0; y < h; y++) {
      const ym = y > 0 ? y - 1 : 0;
      const yp = y < h - 1 ? y + 1 : h - 1;
      for (let x = 0; x < w; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < w - 1 ? x + 1 : w - 1;

        const hTL = src[(ym * w + xm) * 4] / 255.0;
        const hT  = src[(ym * w + x)  * 4] / 255.0;
        const hTR = src[(ym * w + xp) * 4] / 255.0;
        const hL  = src[(y  * w + xm) * 4] / 255.0;
        const hR  = src[(y  * w + xp) * 4] / 255.0;
        const hBL = src[(yp * w + xm) * 4] / 255.0;
        const hB  = src[(yp * w + x)  * 4] / 255.0;
        const hBR = src[(yp * w + xp) * 4] / 255.0;

        const dx = ((hTR + 2.0 * hR + hBR) - (hTL + 2.0 * hL + hBL)) * strength;
        const dy = ((hBL + 2.0 * hB + hBR) - (hTL + 2.0 * hT + hTR)) * strength;
        const nx = -dx;
        const ny = dy;
        const nz = 1.0;
        const invLen = 1.0 / Math.hypot(nx, ny, nz);

        const off = (y * w + x) * 4;
        dst[off]     = Math.round((nx * invLen * 0.5 + 0.5) * 255);
        dst[off + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
        dst[off + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
        dst[off + 3] = 255;
      }
    }
    nCtx.putImageData(dstImg, 0, 0);
    return nCv;
  }

  function buildBlindEmbossedBacksideMaps(item, sealImg) {
    // Adaptive resolution: 480x1440 on mobile (saves 64% iOS WebKit Canvas RAM while staying retina-crisp on 390px screens),
    // full 800x2400 native print resolution on desktop!
    const isMob = document.documentElement.classList.contains("is-mobile-device") || window.innerWidth <= 860;
    const S = isMob ? 0.6 : 1.0;
    const w = Math.round(800 * S), h = Math.round(2400 * S);

    const colCv = document.createElement("canvas");
    colCv.width = w; colCv.height = h;
    const ctx = colCv.getContext("2d");

    const hgtCv = document.createElement("canvas");
    hgtCv.width = w; hgtCv.height = h;
    const bctx = hgtCv.getContext("2d");

    const rghCv = document.createElement("canvas");
    rghCv.width = w; rghCv.height = h;
    const rctx = rghCv.getContext("2d");

    if (!ctx || !bctx || !rctx) {
      const fallbackTex = new THREE.Texture();
      return { colTex: fallbackTex, normalTex: fallbackTex, roughTex: fallbackTex };
    }

    ctx.scale(S, S);
    bctx.scale(S, S);
    rctx.scale(S, S);

    const W = 800, H = 2400;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#161519");
    bg.addColorStop(0.5, "#121115");
    bg.addColorStop(1, "#0e0d11");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, W, H);

    rctx.fillStyle = "rgb(226,226,226)";
    rctx.fillRect(0, 0, W, H);

    function pathCuspedFrame(c, x0, y0, x1, y1, cr) {
      c.beginPath();
      c.moveTo(x0 + cr, y0);
      c.lineTo(x1 - cr, y0);
      c.arc(x1, y0, cr, Math.PI, Math.PI * 0.5, true);
      c.lineTo(x1, y1 - cr);
      c.arc(x1, y1, cr, Math.PI * 1.5, Math.PI, true);
      c.lineTo(x0 + cr, y1);
      c.arc(x0, y1, cr, 0, Math.PI * 1.5, true);
      c.lineTo(x0, y0 + cr);
      c.arc(x0, y0, cr, Math.PI * 0.5, 0, true);
      c.closePath();
    }

    ctx.strokeStyle = "rgba(216, 178, 106, 0.48)";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(42, 46, W - 84, H - 92);
    ctx.save();
    pathCuspedFrame(ctx, 68, 78, W - 68, H - 78, 28);
    ctx.strokeStyle = "rgba(216, 178, 106, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#e8c784";
    ctx.font = '600 54px "NotoSerifSC", serif';
    ctx.textAlign = "center";
    ctx.fillText(item.season + " · " + item.solarTerm, W / 2, 246);

    ctx.fillStyle = "#b09f84";
    ctx.font = '22px "NotoSerifSC", serif';
    ctx.fillText("鄒城孟廟折枝原拓  ｜  " + (item.plaqueTrad || item.plaque), W / 2, 308);

    ctx.strokeStyle = "rgba(214, 176, 104, 0.26)";
    ctx.beginPath(); ctx.moveTo(215, 356); ctx.lineTo(W - 215, 356); ctx.stroke();

    ctx.fillStyle = "#f4ead6";
    ctx.font = '42px "NotoSerifSC", serif';
    rctx.fillStyle = "rgb(78,78,78)";
    rctx.font = '42px "NotoSerifSC", serif';
    rctx.textAlign = "center";

    item.backPoem.forEach((line, colIdx) => {
      const x = 536 - colIdx * 92;
      for (let k = 0; k < line.length; k++) {
        const y = 516 + k * 84;
        ctx.fillText(line[k], x, y);
        rctx.fillText(line[k], x, y);
      }
    });

    ctx.fillStyle = "#d4af6e";
    ctx.font = '23px "NotoSerifSC", serif';
    const q = "「" + item.quote + "」";
    let qy = 1315;
    for (let p = 0; p < q.length; p += 16) {
      ctx.fillText(q.slice(p, p + 16), W / 2, qy);
      qy += 48;
    }
    ctx.fillStyle = "#918068";
    ctx.font = '20px "NotoSerifSC", serif';
    ctx.fillText("—— " + item.quoteSource, W / 2, qy + 18);

    // Traditional Chinese Seal Etiquette ("右题左印 · 压角镇气" — NEVER stamped dead-center like an official certificate!):
    // - Lower-Right (x = 590..662): Delicate vertical gilded colophon & solar coordinate
    // - Lower-Left Corner (x = 136..238, y = 1988..2142): Hand-carved vermilion Jinshi corner seal (左下压角印)!
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(214, 178, 108, 0.72)";
    ctx.font = '19px "NotoSerifSC", serif';
    const colR1 = "亞聖故里四時雅集";
    const colR2 = "孟府孟廟金石原拓";
    for (let k = 0; k < colR1.length; k++) {
      ctx.fillText(colR1[k], 644, 1986 + k * 23);
      ctx.fillText(colR2[k], 606, 1986 + k * 23);
    }
    ctx.strokeStyle = "rgba(214, 176, 104, 0.28)";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(625, 1972);
    ctx.lineTo(625, 2152);
    ctx.stroke();

    ctx.fillStyle = "rgba(196, 62, 48, 0.85)";
    ctx.beginPath();
    ctx.arc(644, 1962, 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (sealImg) {
      const sx = 114, sy = 1954, sw = 138, sh = 208;
      ctx.drawImage(sealImg, sx, sy, sw, sh);
      bctx.fillStyle = "rgb(96,96,96)";
      bctx.fillRect(sx + 2, sy + 2, sw - 4, sh - 4);
    }

    const normalCv = heightCanvasToNormalCanvas(hgtCv, 1.2);
    // Immediately release temporary height canvas backing store to conserve iOS WebKit Canvas memory!
    hgtCv.width = 1;
    hgtCv.height = 1;

    const colTex = new THREE.CanvasTexture(colCv);
    colTex.encoding = THREE.sRGBEncoding;
    const normalTex = new THREE.CanvasTexture(normalCv);
    const roughTex = new THREE.CanvasTexture(rghCv);
    return { colTex, normalTex, roughTex };
  }

  // =========================================================================
  // PART 3: THICK WOVEN SONG-BROCADE HARDCOVER & LAID XUAN-PAPER 3D《孟子》TOME
  // =========================================================================
  function pageArchZ(u) {
    return -0.24 * Math.exp(-15.0 * u * u) + Math.sin(Math.pow(u, 0.85) * Math.PI * 0.86) * 0.32;
  }

  function buildCurvedTopPageGeometry(pageW, pageH, isRightSide, segsX, segsY, zOffset, curlAmp) {
    const sx = segsX || 36, sy = segsY || 18;
    const geom = new THREE.PlaneGeometry(pageW, pageH, sx, sy);
    geom.translate(isRightSide ? pageW / 2 : -pageW / 2, 0, 0);

    const pos = geom.attributes.position;
    const zOff = zOffset || 0;
    const curl = curlAmp || 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = Math.abs(x) / pageW;
      const vy = Math.abs(y) / (pageH / 2);
      const cornerCurl = Math.pow(u, 3.2) * (0.4 + 0.6 * Math.pow(vy, 2.0)) * curl;
      pos.setZ(i, pageArchZ(u) + zOff + cornerCurl);
    }
    geom.computeVertexNormals();
    return geom;
  }

  function buildSculptedPageBlockWallsGeometry(pageW, pageH, thickness, isRightSide) {
    const positions = [];
    const uvs = [];
    const indices = [];

    function addQuadStrip(ptsTop, ptsBot, uScale) {
      const baseIdx = positions.length / 3;
      const n = ptsTop.length;
      const rows = 12;
      for (let r = 0; r <= rows; r++) {
        const tv = r / rows;
        const fascicleIn = Math.sin(tv * Math.PI * 6) < -0.76 ? -0.022 : 0.0;
        const deckle = Math.sin(tv * 47.0) * 0.008;

        for (let i = 0; i < n; i++) {
          const pT = ptsTop[i], pB = ptsBot[i];
          const x = pT.x + (pB.x - pT.x) * tv + pT.nx * (fascicleIn + deckle);
          const y = pT.y + (pB.y - pT.y) * tv + pT.ny * (fascicleIn + deckle);
          const z = pT.z + (pB.z - pT.z) * tv;
          positions.push(x, y, z);
          uvs.push((i / (n - 1)) * uScale, tv);
        }
      }
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < n - 1; i++) {
          const a = baseIdx + r * n + i;
          const b = a + 1;
          const c = a + n;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }

    const sgn = isRightSide ? 1 : -1;
    const stepsX = 36, stepsY = 24;

    const botTop = [], botBot = [];
    for (let i = 0; i <= stepsX; i++) {
      const t = i / stepsX;
      const u = isRightSide ? t : (1.0 - t);
      const x = isRightSide ? u * pageW : -u * pageW;
      botTop.push({ x, y: -pageH / 2, z: pageArchZ(u) - 0.008, nx: 0, ny: -1 });
      botBot.push({ x: x * 1.015, y: -pageH / 2 - 0.03, z: pageArchZ(u) * 0.25 - thickness, nx: 0, ny: -1 });
    }
    addQuadStrip(botTop, botBot, 2.4);

    const topTop = [], topBot = [];
    for (let i = 0; i <= stepsX; i++) {
      const t = i / stepsX;
      const u = isRightSide ? (1.0 - t) : t;
      const x = isRightSide ? u * pageW : -u * pageW;
      topTop.push({ x, y: pageH / 2, z: pageArchZ(u) - 0.008, nx: 0, ny: 1 });
      topBot.push({ x: x * 1.015, y: pageH / 2 + 0.02, z: pageArchZ(u) * 0.25 - thickness, nx: 0, ny: 1 });
    }
    addQuadStrip(topTop, topBot, 2.4);

    const sideTop = [], sideBot = [];
    for (let j = 0; j <= stepsY; j++) {
      const tv = j / stepsY;
      const y = isRightSide ? (-pageH / 2 + tv * pageH) : (pageH / 2 - tv * pageH);
      const x = sgn * pageW;
      sideTop.push({ x, y, z: pageArchZ(1.0) - 0.008, nx: sgn, ny: 0 });
      sideBot.push({ x: x + sgn * 0.055, y, z: pageArchZ(1.0) * 0.25 - thickness, nx: sgn, ny: 0 });
    }
    addQuadStrip(sideTop, sideBot, 3.2);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  function buildThickBeveledHardcoverBoard(bw, bh, depth) {
    const s = new THREE.Shape();
    const hw = bw / 2, hh = bh / 2, r = 0.08;
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

    const g = new THREE.ExtrudeGeometry(s, {
      depth: depth,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.032,
      bevelThickness: 0.032
    });
    g.translate(0, 0, -depth / 2);
    return g;
  }

  function createSculpted3DAncientTome(textures, pageW, pageH) {
    const bookGroup = new THREE.Group();
    const THICK = 0.78;

    bookGroup.position.set(0, -0.18, -2.42);
    bookGroup.rotation.set(-0.42, 0.03, -0.035);
    bookGroup.visible = false;

    const brocadeMat = new THREE.MeshStandardMaterial({
      map: textures.book_cover,
      bumpMap: textures.book_cover,
      bumpScale: 0.022,
      roughness: 0.88,
      metalness: 0.06
    });
    const linerMat = new THREE.MeshLambertMaterial({
      map: textures.book_stack,
      color: 0xd8c7a8
    });

    const boardGeom = buildThickBeveledHardcoverBoard(pageW + 0.34, pageH + 0.44, 0.18);
    const linerGeom = new THREE.BoxGeometry(pageW + 0.22, pageH + 0.30, 0.045);

    [-1, 1].forEach((sgn) => {
      const bGrp = new THREE.Group();
      bGrp.position.set(sgn * (pageW / 2 + 0.11), -0.02, -THICK - 0.11);
      bGrp.rotation.y = -sgn * 0.038;

      const outerBoard = new THREE.Mesh(boardGeom, brocadeMat);
      bGrp.add(outerBoard);

      const pastedown = new THREE.Mesh(linerGeom, linerMat);
      pastedown.position.set(-sgn * 0.03, 0, 0.115);
      bGrp.add(pastedown);

      const brassMat = new THREE.MeshStandardMaterial({ color: 0xa88242, roughness: 0.52, metalness: 0.65 });
      [-1, 1].forEach((sy) => {
        const cGuard = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.40, 0.255), brassMat);
        cGuard.position.set(sgn * ((pageW + 0.34) / 2 - 0.16), sy * ((pageH + 0.44) / 2 - 0.16), 0);
        bGrp.add(cGuard);
      });

      bookGroup.add(bGrp);
    });

    const spineCradle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, pageH + 0.46, 24, 1, true, Math.PI * 0.62, Math.PI * 0.76),
      brocadeMat
    );
    spineCradle.position.set(0, -0.02, -THICK + 0.06);
    bookGroup.add(spineCradle);

    const stackMat = new THREE.MeshLambertMaterial({
      map: textures.book_stack,
      side: THREE.DoubleSide
    });
    const wallL = new THREE.Mesh(buildSculptedPageBlockWallsGeometry(pageW, pageH, THICK, false), stackMat);
    const wallR = new THREE.Mesh(buildSculptedPageBlockWallsGeometry(pageW, pageH, THICK, true), stackMat);
    bookGroup.add(wallL, wallR);

    const looseTones = [0xdfd0b4, 0xd4c3a3, 0xcab795];
    [0.14, 0.32, 0.52].forEach((depthFrac, sIdx) => {
      const lMat = new THREE.MeshLambertMaterial({
        map: textures["bookL_spring"],
        color: looseTones[sIdx],
        side: THREE.DoubleSide
      });
      const zOff = -depthFrac * THICK * 0.80;
      const curl = 0.055 + sIdx * 0.04;
      const lSheet = new THREE.Mesh(buildCurvedTopPageGeometry(pageW * (1.005 + sIdx * 0.004), pageH * (1.004 + sIdx * 0.003), false, 26, 12, zOff, curl), lMat);
      const rSheet = new THREE.Mesh(buildCurvedTopPageGeometry(pageW * (1.005 + sIdx * 0.004), pageH * (1.004 + sIdx * 0.003), true, 26, 12, zOff, curl), lMat);
      bookGroup.add(lSheet, rSheet);
    });

    function makeRevealingXuanPageMaterial(initMap, isRightSide) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: initMap },
          uPaperBaseMap: { value: textures.book_stack },
          uInkReveal: { value: 1.0 },
          uShadowPos: { value: isRightSide ? -1.0 : 2.0 },
          uShadowAmp: { value: 0.0 },
          uIsRight: { value: isRightSide ? 1.0 : 0.0 }
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalW;
          void main() {
            vUv = uv;
            vNormalW = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform sampler2D uPaperBaseMap;
          uniform float uInkReveal;
          uniform float uShadowPos;
          uniform float uShadowAmp;
          uniform float uIsRight;
          varying vec2 vUv;
          varying vec3 vNormalW;

          void main() {
            vec4 texCol = texture2D(uMap, vUv);
            // Warm Xuan-paper fiber blank tone (estimated smoothly from local bright paper tone)
            vec3 paperBlank = max(texCol.rgb, vec3(0.915, 0.868, 0.775));
            // Progressive sumi-ink condensation behind the turning page:
            // u = distance from spine (0 at spine -> 1 at outer page edge)
            float uSpine = (uIsRight > 0.5) ? vUv.x : (1.0 - vUv.x);
            // Soft directional ink-awakening wave sweeping across the newly uncovered sheet
            float waveMask = clamp(uInkReveal * 1.45 - (1.0 - uSpine) * 0.36, 0.0, 1.0);
            float inkAlpha = smoothstep(0.0, 1.0, waveMask);
            vec3 pageRgb = mix(paperBlank, texCol.rgb, inkAlpha);

            // Realistic soft moving cast-shadow from the curling Xuan-paper sheet above!
            float distToCrease = uSpine - uShadowPos;
            float castShadow = exp(-pow(distToCrease * 3.4, 2.0)) * uShadowAmp * 0.30;
            // Subtle spine gutter ambient occlusion
            float spineAO = (1.0 - smoothstep(0.0, 0.14, uSpine)) * 0.13;

            // Gentle Lambertian curvature shading matching the 3D book lighting
            float ndl = clamp(dot(normalize(vNormalW), normalize(vec3(0.32, 0.42, 0.85))), 0.68, 1.04);
            vec3 lit = pageRgb * ndl * (1.0 - castShadow - spineAO);
            gl_FragColor = vec4(lit, 1.0);
          }
        `,
        side: THREE.FrontSide
      });
    }

    const leftPageMat = makeRevealingXuanPageMaterial(textures["bookL_spring"], false);
    const rightPageMat = makeRevealingXuanPageMaterial(textures["bookR_spring"], true);

    const leftPageMesh = new THREE.Mesh(buildCurvedTopPageGeometry(pageW, pageH, false, 40, 20, 0.006, 0.048), leftPageMat);
    const rightPageMesh = new THREE.Mesh(buildCurvedTopPageGeometry(pageW, pageH, true, 40, 20, 0.006, 0.048), rightPageMat);
    bookGroup.add(leftPageMesh, rightPageMesh);

    const flipPivot = new THREE.Group();
    flipPivot.position.set(0, 0, 0.0);
    flipPivot.visible = false;
    bookGroup.add(flipPivot);

    // Match the exact resting arch & corner curl of rightPageMesh/leftPageMesh (+0.008 clearance) so p=0 and p=1 NEVER clip!
    const baseFlipGeomF = buildCurvedTopPageGeometry(pageW, pageH, true, 40, 20, 0.014, 0.048);
    const baseFlipGeomB = baseFlipGeomF.clone();
    // Flip horizontal UV on BackSide so when rotated 180° onto the left page (-pageW..0), text matches leftPageMesh 1:1!
    const uvB = baseFlipGeomB.attributes.uv;
    for (let i = 0; i < uvB.count; i++) {
      uvB.setX(i, 1.0 - uvB.getX(i));
    }
    uvB.needsUpdate = true;

    const flipPageFront = new THREE.Mesh(
      baseFlipGeomF,
      new THREE.MeshLambertMaterial({ map: textures["bookR_spring"], side: THREE.FrontSide, transparent: true, opacity: 1.0 })
    );
    const flipPageBack = new THREE.Mesh(
      baseFlipGeomB,
      new THREE.MeshLambertMaterial({ map: textures["bookL_summer"], side: THREE.BackSide, transparent: true, opacity: 1.0 })
    );
    flipPivot.add(flipPageFront, flipPageBack);

    const flipBasePositionsF = Float32Array.from(baseFlipGeomF.attributes.position.array);
    const flipBasePositionsB = Float32Array.from(baseFlipGeomB.attributes.position.array);

    return {
      bookGroup,
      leftPageMesh,
      rightPageMesh,
      flipPivot,
      flipPageFront,
      flipPageBack,
      flipBasePositionsF,
      flipBasePositionsB
    };
  }

  window.MengmiaoPortal3D = {
    STENCIL_REF,
    buildFourSeasonMirrorWorlds,
    buildBlindEmbossedBacksideMaps,
    createSculpted3DAncientTome
  };
})();
