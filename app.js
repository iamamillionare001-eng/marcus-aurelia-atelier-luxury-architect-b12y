(function () {
  'use strict';

  // ============================================================
  // UTILITIES & HELPERS
  // ============================================================
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeOutQuart = t => 1 - Math.pow(1 - t, 4);

  // ============================================================
  // WEB AUDIO CHIMES (Procedural Synthesis)
  // ============================================================
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.unlocked = false;
      this.hoverBuffer = null;
      this.clickBuffer = null;
      this.init();
    }
    init() {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.createChimes();
        document.addEventListener('pointerdown', () => this.unlock(), { once: true });
        document.addEventListener('keydown', () => this.unlock(), { once: true });
      } catch (e) { console.warn('Web Audio unavailable', e); }
    }
    unlock() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      this.unlocked = true;
    }
    createChimes() {
      if (!this.ctx) return;
      const sr = this.ctx.sampleRate;
      // Hover: soft sine pluck ~880Hz
      const hDur = 0.12, hSamples = sr * hDur;
      this.hoverBuffer = this.ctx.createBuffer(1, hSamples, sr);
      const hData = this.hoverBuffer.getChannelData(0);
      for (let i = 0; i < hSamples; i++) {
        const t = i / sr;
        hData[i] = Math.sin(2 * Math.PI * 880 * t) * Math.exp(-t * 30) * 0.15;
      }
      // Click: brighter dual-tone ~1100/1320Hz
      const cDur = 0.18, cSamples = sr * cDur;
      this.clickBuffer = this.ctx.createBuffer(1, cSamples, sr);
      const cData = this.clickBuffer.getChannelData(0);
      for (let i = 0; i < cSamples; i++) {
        const t = i / sr;
        cData[i] = (Math.sin(2 * Math.PI * 1100 * t) + Math.sin(2 * Math.PI * 1320 * t)) * 0.5 * Math.exp(-t * 25) * 0.18;
      }
    }
    play(buffer) {
      if (!this.unlocked || !this.ctx || !buffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.35;
      src.connect(gain).connect(this.ctx.destination);
      src.start();
    }
    hover() { this.play(this.hoverBuffer); }
    click() { this.play(this.clickBuffer); }
  }

  // ============================================================
  // THREE.JS SCENE MANAGER
  // ============================================================
  class SceneManager {
    constructor() {
      this.container = $('#scene');
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.scrollY = 0;
      this.targetScrollY = 0;
      this.mouse = { x: 0, y: 0 };
      this.targetMouse = { x: 0, y: 0 };
      this.lightingMode = 'golden';
      this.time = 0;
      this.pavilion = null;
      this.dustParticles = null;
      this.dustGeometry = null;
      this.dustMaterial = null;
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.controls = null;
      this.lights = {};
      this.initThree();
      this.createPavilion();
      this.createDust();
      this.createLights();
      this.bindEvents();
      this.animate();
    }

    initThree() {
      if (typeof THREE === 'undefined') {
        console.error('Three.js not loaded');
        return;
      }
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      this.renderer.setSize(this.width, this.height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.1;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(50, this.width / this.height, 0.1, 200);
      this.camera.position.set(0, 3, 12);

      // Subtle fog for depth
      this.scene.fog = new THREE.FogExp2(0x0a0a0a, 0.015);
    }

    createPavilion() {
      const pavilion = new THREE.Group();
      pavilion.name = 'pavilion';

      // Materials
      const concreteMat = new THREE.MeshStandardMaterial({
        color: 0x3a3a38,
        roughness: 0.9,
        metalness: 0.05,
        envMapIntensity: 0.3
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xd4b66a,
        roughness: 0.35,
        metalness: 0.85,
        envMapIntensity: 1.0
      });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x1a1a1a,
        roughness: 0.05,
        metalness: 0.0,
        transmission: 0.95,
        thickness: 0.5,
        ior: 1.5,
        envMapIntensity: 1.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05
      });

      // Base platform
      const baseGeo = new THREE.BoxGeometry(8, 0.4, 8);
      const base = new THREE.Mesh(baseGeo, concreteMat);
      base.position.y = 0.2;
      base.castShadow = true;
      base.receiveShadow = true;
      pavilion.add(base);

      // Columns (brutalist)
      const colGeo = new THREE.BoxGeometry(0.6, 6, 0.6);
      const colPositions = [
        [-3.5, 0, -3.5], [3.5, 0, -3.5], [3.5, 0, 3.5], [-3.5, 0, 3.5],
        [-3.5, 0, 0], [3.5, 0, 0], [0, 0, -3.5], [0, 0, 3.5]
      ];
      colPositions.forEach(pos => {
        const col = new THREE.Mesh(colGeo, concreteMat);
        col.position.set(pos[0], pos[1] + 3.2, pos[2]);
        col.castShadow = true;
        col.receiveShadow = true;
        pavilion.add(col);
      });

      // Brass column caps
      const capGeo = new THREE.BoxGeometry(0.7, 0.15, 0.7);
      colPositions.forEach(pos => {
        const cap = new THREE.Mesh(capGeo, brassMat);
        cap.position.set(pos[0], pos[1] + 6.15, pos[2]);
        cap.castShadow = true;
        pavilion.add(cap);
      });

      // Roof slab
      const roofGeo = new THREE.BoxGeometry(9, 0.35, 9);
      const roof = new THREE.Mesh(roofGeo, concreteMat);
      roof.position.y = 6.5;
      roof.castShadow = true;
      roof.receiveShadow = true;
      pavilion.add(roof);

      // Brass roof trim
      const trimGeo = new THREE.BoxGeometry(9.2, 0.08, 9.2);
      const trim = new THREE.Mesh(trimGeo, brassMat);
      trim.position.y = 6.75;
      trim.castShadow = true;
      pavilion.add(trim);

      // Glass infill panels (between columns)
      const glassGeo = new THREE.BoxGeometry(2.8, 5.5, 0.08);
      const glassPositions = [
        [-3.5, 0, -1.75], [-3.5, 0, 1.75],
        [3.5, 0, -1.75], [3.5, 0, 1.75],
        [-1.75, 0, -3.5], [1.75, 0, -3.5],
        [-1.75, 0, 3.5], [1.75, 0, 3.5]
      ];
      glassPositions.forEach((pos, i) => {
        const glass = new THREE.Mesh(glassGeo, glassMat);
        glass.position.set(pos[0], pos[1] + 3.0, pos[2]);
        glass.rotation.y = (i < 4) ? 0 : Math.PI / 2;
        glass.castShadow = true;
        pavilion.add(glass);
      });

      // Floating staircase (brass accents)
      const stepGeo = new THREE.BoxGeometry(2.5, 0.12, 0.9);
      for (let i = 0; i < 8; i++) {
        const step = new THREE.Mesh(stepGeo, brassMat);
        step.position.set(0, 0.5 + i * 0.35, -3.8 + i * 0.25);
        step.rotation.x = -0.05;
        step.castShadow = true;
        pavilion.add(step);
      }

      // Central sculptural element (brass)
      const sculptGeo = new THREE.TorusKnotGeometry(0.6, 0.18, 120, 16, 2, 3);
      const sculpt = new THREE.Mesh(sculptGeo, brassMat);
      sculpt.position.set(0, 4.5, 0);
      sculpt.castShadow = true;
      pavilion.add(sculpt);
      this.sculpture = sculpt;

      this.pavilion = pavilion;
      this.scene.add(pavilion);
    }

    createDust() {
      const count = 1200;
      this.dustGeometry = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const alphas = new Float32Array(count);
      const offsets = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        const r = 4 + Math.random() * 8;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) + 3;
        positions[i * 3 + 2] = r * Math.cos(phi);
        sizes[i] = 0.015 + Math.random() * 0.035;
        alphas[i] = 0.15 + Math.random() * 0.35;
        offsets[i * 3] = Math.random() * Math.PI * 2;
        offsets[i * 3 + 1] = 0.1 + Math.random() * 0.4;
        offsets[i * 3 + 2] = Math.random() * Math.PI * 2;
      }

      this.dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.dustGeometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
      this.dustGeometry.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));
      this.dustGeometry.setAttribute('offset', new THREE.BufferAttribute(offsets, 3));

      this.dustMaterial = new THREE.PointsMaterial({
        size: 1,
        vertexColors: false,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true
      });

      // Custom shader for golden dust
      this.dustMaterial.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = { value: 0 };
        shader.uniforms.uColor = { value: new THREE.Color(0xd4b66a) };
        shader.vertexShader = `
          attribute float size;
          attribute float alpha;
          attribute vec3 offset;
          uniform float uTime;
          varying float vAlpha;
          varying float vSize;
          ${shader.vertexShader}
        `.replace(
          'void main() {',
          `void main() {
            vAlpha = alpha;
            vSize = size;
            vec3 pos = position;
            pos.x += sin(uTime * offset.y + offset.x) * 0.3;
            pos.y += cos(uTime * offset.y + offset.z) * 0.2;
            pos.z += sin(uTime * offset.y + offset.x + 1.0) * 0.3;
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        `
        ).replace(
          'gl_PointSize = size;',
          'gl_PointSize = vSize * (300.0 / -mvPosition.z);'
        );
        shader.fragmentShader = `
          uniform vec3 uColor;
          varying float vAlpha;
          ${shader.fragmentShader}
        `.replace(
          'void main() {',
          `void main() {
            float dist = length(gl_PointCoord - 0.5);
            if (dist > 0.5) discard;
            float alpha = smoothstep(0.5, 0.0, dist) * vAlpha;
            gl_FragColor = vec4(uColor, alpha);
        `
        );
        this.dustShader = shader;
      };

      this.dustParticles = new THREE.Points(this.dustGeometry, this.dustMaterial);
      this.scene.add(this.dustParticles);
    }

    createLights() {
      // Ambient
      this.lights.ambient = new THREE.AmbientLight(0x222222, 0.4);
      this.scene.add(this.lights.ambient);

      // Golden Hour - warm directional + rim
      this.lights.goldenKey = new THREE.DirectionalLight(0xffd4a3, 2.2);
      this.lights.goldenKey.position.set(5, 8, 3);
      this.lights.goldenKey.castShadow = true;
      this.lights.goldenKey.shadow.mapSize.set(2048, 2048);
      this.lights.goldenKey.shadow.camera.near = 0.5;
      this.lights.goldenKey.shadow.camera.far = 30;
      this.lights.goldenKey.shadow.camera.left = -12;
      this.lights.goldenKey.shadow.camera.right = 12;
      this.lights.goldenKey.shadow.camera.top = 12;
      this.lights.goldenKey.shadow.camera.bottom = -12;
      this.lights.goldenKey.shadow.bias = -0.0005;
      this.scene.add(this.lights.goldenKey);

      this.lights.goldenRim = new THREE.DirectionalLight(0xffb86b, 1.0);
      this.lights.goldenRim.position.set(-6, 4, -6);
      this.scene.add(this.lights.goldenRim);

      this.lights.goldenFill = new THREE.HemisphereLight(0xffd4a3, 0x1a1a1a, 0.6);
      this.scene.add(this.lights.goldenFill);

      // Twilight - cool blue/purple
      this.lights.twilightKey = new THREE.DirectionalLight(0x8aa4d4, 1.5);
      this.lights.twilightKey.position.set(-4, 10, 5);
      this.lights.twilightKey.castShadow = true;
      this.lights.twilightKey.shadow.mapSize.set(2048, 2048);
      this.lights.twilightKey.shadow.camera.near = 0.5;
      this.lights.twilightKey.shadow.camera.far = 30;
      this.lights.twilightKey.shadow.camera.left = -12;
      this.lights.twilightKey.shadow.camera.right = 12;
      this.lights.twilightKey.shadow.camera.top = 12;
      this.lights.twilightKey.shadow.camera.bottom = -12;
      this.scene.add(this.lights.twilightKey);

      this.lights.twilightRim = new THREE.DirectionalLight(0xb8a0d4, 0.8);
      this.lights.twilightRim.position.set(6, 3, -4);
      this.scene.add(this.lights.twilightRim);

      this.lights.twilightFill = new THREE.HemisphereLight(0x8aa4d4, 0x0a0a1a, 0.4);
      this.scene.add(this.lights.twilightFill);

      // Studio Daylight - neutral bright
      this.lights.studioKey = new THREE.DirectionalLight(0xffffff, 2.5);
      this.lights.studioKey.position.set(0, 12, 0);
      this.lights.studioKey.castShadow = true;
      this.lights.studioKey.shadow.mapSize.set(2048, 2048);
      this.lights.studioKey.shadow.camera.near = 0.5;
      this.lights.studioKey.shadow.camera.far = 30;
      this.lights.studioKey.shadow.camera.left = -12;
      this.lights.studioKey.shadow.camera.right = 12;
      this.lights.studioKey.shadow.camera.top = 12;
      this.lights.studioKey.shadow.camera.bottom = -12;
      this.scene.add(this.lights.studioKey);

      this.lights.studioFill = new THREE.HemisphereLight(0xf0f0f0, 0x333333, 1.0);
      this.scene.add(this.lights.studioFill);

      this.lights.studioAccent = new THREE.DirectionalLight(0xfff8e8, 0.6);
      this.lights.studioAccent.position.set(5, 5, 5);
      this.scene.add(this.lights.studioAccent);

      // Set initial mode
      this.setLightingMode('golden');
    }

    setLightingMode(mode) {
      this.lightingMode = mode;
      const modes = ['golden', 'twilight', 'studio'];
      modes.forEach(m => {
        const on = m === mode;
        ['Key', 'Rim', 'Fill', 'Accent'].forEach(suffix => {
          const key = m + suffix.charAt(0).toLowerCase() + suffix.slice(1);
          if (this.lights[key]) this.lights[key].visible = on;
        });
      });
      // Update dust color
      if (this.dustMaterial && this.dustMaterial.uniforms) {
        const colors = {
          golden: new THREE.Color(0xd4b66a),
          twilight: new THREE.Color(0xb8a0d4),
          studio: new THREE.Color(0xfff0d0)
        };
        this.dustMaterial.uniforms.uColor.value = colors[mode];
      }
      // Update renderer exposure slightly
      this.renderer.toneMappingExposure = mode === 'twilight' ? 1.3 : mode === 'studio' ? 1.0 : 1.1;
    }

    bindEvents() {
      window.addEventListener('resize', () => this.onResize());
      window.addEventListener('scroll', () => this.onScroll(), { passive: true });
      window.addEventListener('mousemove', e => this.onMouseMove(e));
      window.addEventListener('touchmove', e => this.onTouchMove(e), { passive: true });

      // Lighting controls
      $$('.lighting-controls button').forEach(btn => {
        btn.addEventListener('click', () => {
          $$('.lighting-controls button').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.setLightingMode(btn.dataset.mode);
          audioEngine.click();
        });
        btn.addEventListener('mouseenter', () => audioEngine.hover());
      });
    }

    onResize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.width, this.height);
    }

    onScroll() {
      this.targetScrollY = window.scrollY;
    }

    onMouseMove(e) {
      this.targetMouse.x = (e.clientX / this.width) * 2 - 1;
      this.targetMouse.y = -(e.clientY / this.height) * 2 + 1;
    }

    onTouchMove(e) {
      if (e.touches[0]) {
        this.targetMouse.x = (e.touches[0].clientX / this.width) * 2 - 1;
        this.targetMouse.y = -(e.touches[0].clientY / this.height) * 2 + 1;
      }
    }

    animate() {
      requestAnimationFrame(() => this.animate());
      this.update();
      this.render();
    }

    update() {
      const dt = 1 / 60;
      this.time += dt;

      // Smooth scroll interpolation
      this.scrollY = lerp(this.scrollY, this.targetScrollY, 0.08);

      // Mouse parallax interpolation
      this.mouse.x = lerp(this.mouse.x, this.targetMouse.x, 0.05);
      this.mouse.y = lerp(this.mouse.y, this.targetMouse.y, 0.05);

      // Pavilion rotation & zoom based on scroll
      if (this.pavilion) {
        const scrollProgress = clamp(this.scrollY / (document.body.scrollHeight - window.innerHeight), 0, 1);
        const heroProgress = clamp(this.scrollY / window.innerHeight, 0, 1);

        // Rotation
        this.pavilion.rotation.y = lerp(this.pavilion.rotation.y, scrollProgress * Math.PI * 0.6, 0.03);
        this.pavilion.rotation.x = lerp(this.pavilion.rotation.x, Math.sin(scrollProgress * Math.PI) * 0.08, 0.03);

        // Focal zoom (camera dolly)
        const targetZ = lerp(12, 8, heroProgress);
        this.camera.position.z = lerp(this.camera.position.z, targetZ + this.mouse.y * 0.8, 0.05);
        this.camera.position.x = lerp(this.camera.position.x, this.mouse.x * 1.5, 0.05);
        this.camera.position.y = lerp(this.camera.position.y, 3 + this.mouse.y * 0.5, 0.05);

        // Sculpture animation
        if (this.sculpture) {
          this.sculpture.rotation.x += 0.002;
          this.sculpture.rotation.y += 0.003;
          this.sculpture.position.y = 4.5 + Math.sin(this.time * 0.7) * 0.15;
        }
      }

      // Dust animation
      if (this.dustParticles) {
        this.dustParticles.rotation.y += 0.00015;
        this.dustParticles.rotation.x += 0.00005;
        if (this.dustMaterial && this.dustMaterial.uniforms) {
          this.dustMaterial.uniforms.uTime.value = this.time;
        }
        // Subtle scroll-reactive dust movement
        this.dustParticles.position.y = Math.sin(this.time * 0.1) * 0.2 + this.scrollY * 0.0005;
      }

      // Camera look at pavilion center
      this.camera.lookAt(0, 2.5, 0);
    }

    render() {
      this.renderer.render(this.scene, this.camera);
    }
  }

  // ============================================================
  // SCROLL REVEALS (IntersectionObserver)
  // ============================================================
  function initScrollReveals() {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });

    $$('.section:not(.hero) > *').forEach(el => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(40px)';
      el.style.transition = 'opacity 0.8s cubic-bezier(0.16, 1, 0.3, 1), transform 0.8s cubic-bezier(0.16, 1, 0.3, 1)';
      observer.observe(el);
    });

    // Add visible class styles dynamically
    const style = document.createElement('style');
    style.textContent = `
      .section > *.visible { opacity: 1 !important; transform: translateY(0) !important; }
      .service, .card { opacity: 0; transform: translateY(40px); transition: opacity 0.7s cubic-bezier(0.16,1,0.3,1), transform 0.7s cubic-bezier(0.16,1,0.3,1); }
      .service.visible, .card.visible { opacity: 1; transform: translateY(0); }
    `;
    document.head.appendChild(style);

    // Staggered reveals for grid items
    const gridObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const cards = $$('.card', entry.target);
          cards.forEach((card, i) => {
            setTimeout(() => card.classList.add('visible'), i * 120);
          });
          gridObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    $('#projects .grid') && gridObserver.observe($('#projects .grid'));

    const serviceObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const services = $$('.service', entry.target);
          services.forEach((svc, i) => {
            setTimeout(() => svc.classList.add('visible'), i * 100);
          });
          serviceObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    $('#services .service-list') && serviceObserver.observe($('#services .service-list'));
  }

  // ============================================================
  // 3D CARD TILT EFFECT
  // ============================================================
  function initCardTilt() {
    $$('.card').forEach(card => {
      const inner = card.querySelector('.card-inner');
      if (!inner) return;

      let rafId = null;
      let targetX = 0, targetY = 0;
      let currentX = 0, currentY = 0;

      const animate = () => {
        currentX = lerp(currentX, targetX, 0.15);
        currentY = lerp(currentY, targetY, 0.15);
        inner.style.transform = `perspective(1000px) rotateX(${currentX}deg) rotateY(${currentY}deg) scale3d(1.02,1.02,1.02)`;
        rafId = requestAnimationFrame(animate);
      };

      card.addEventListener('mousemove', e => {
        const rect = card.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        targetY = clamp((cy - e.clientY) / (rect.height / 2) * 12, -12, 12);
        targetX = clamp((e.clientX - cx) / (rect.width / 2) * 12, -12, 12);
      });

      card.addEventListener('mouseenter', () => {
        animate();
        audioEngine.hover();
        inner.style.transition = 'transform 0.1s linear, box-shadow 0.3s ease';
        inner.style.boxShadow = '0 30px 60px -12px rgba(212,182,106,0.25), 0 0 80px -20px rgba(212,182,106,0.1)';
      });

      card.addEventListener('mouseleave', () => {
        targetX = targetY = 0;
        inner.style.transition = 'transform 0.6s cubic-bezier(0.16,1,0.3,1), box-shadow 0.4s ease';
        inner.style.boxShadow = '';
        setTimeout(() => cancelAnimationFrame(rafId), 600);
      });

      card.addEventListener('click', () => {
        audioEngine.click();
        openModal(card.dataset.project);
      });

      // Keyboard accessibility
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          audioEngine.click();
          openModal(card.dataset.project);
        }
      });
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `View project: ${card.querySelector('h3')?.textContent || 'Project'}`);
    });
  }

  // ============================================================
  // MODAL VIEWER
  // ============================================================
  const projectData = {
    '1': {
      title: 'Brutalist Pavilion',
      img: 'https://via.placeholder.com/1200x800?text=Brutalist+Pavilion',
      desc: 'A monolithic concrete pavilion with brass accents, situated in a rugged coastal landscape. The design explores the tension between raw materiality and refined detailing. Features include cast-in-place concrete walls, custom brass window frames, and a floating roof slab that appears to defy gravity. The interior spaces are choreographed around a central sculptural stair, with frameless glazing dissolving boundaries between shelter and site.'
    },
    '2': {
      title: 'Urban Loft',
      img: 'https://via.placeholder.com/1200x800?text=Urban+Loft',
      desc: 'Adaptive reuse of a 1920s industrial warehouse into a light-filled residential loft. Original timber columns and brick arches are preserved and celebrated, while new interventions in brushed brass and smoked glass introduce a contemporary layer. The open plan is zoned through furniture and material transitions rather than walls, with a custom brass-clad kitchen volume anchoring the living space.'
    },
    '3': {
      title: 'Resort Villa',
      img: 'https://via.placeholder.com/1200x800?text=Resort+Villa',
      desc: 'A private villa cascading down a tropical hillside, organized as a series of pavilions connected by covered walkways. Local stone and timber form the material palette, with brass hardware and lighting providing warm accents. Each pavilion frames a specific view — ocean, canopy, garden — while deep overhangs and operable screens mediate the tropical climate. The master suite features a cantilevered brass-framed pool projecting over the slope.'
    }
  };

  let lastFocused = null;
  function openModal(projectId) {
    const data = projectData[projectId];
    if (!data) return;
    const modal = $('#modal');
    const title = $('#modal-title');
    const img = $('.modal-body img');
    const desc = $('.modal-body p');

    title.textContent = data.title;
    img.src = data.img;
    img.alt = data.title;
    desc.textContent = data.desc;

    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    // Focus management
    lastFocused = document.activeElement;
    const closeBtn = $('.modal-close');
    closeBtn.focus();

    // Trap focus
    modal.addEventListener('keydown', trapFocus);
  }

  function closeModal() {
    const modal = $('#modal');
    modal.classList.add('hidden');
    document.body.style.overflow = '';
    modal.removeEventListener('keydown', trapFocus);
    if (lastFocused) lastFocused.focus();
  }

  function trapFocus(e) {
    if (e.key !== 'Tab') return;
    const modal = $('#modal');
    const focusable = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  }

  function initModal() {
    $('.modal-close').addEventListener('click', () => { audioEngine.click(); closeModal(); });
    $('#modal').addEventListener('click', e => { if (e.target === $('#modal')) closeModal(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal(); });
  }

  // ============================================================
  // FORM VALIDATION
  // ============================================================
  function initFormValidation() {
    const form = $('#booking-form');
    const fields = {
      name: { el: $('#name'), validate: v => v.trim().length >= 2, msg: 'Please enter your full name (min 2 characters)' },
      email: { el: $('#email'), validate: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), msg: 'Please enter a valid email address' },
      date: { el: $('#date'), validate: v => {
        if (!v) return false;
        const selected = new Date(v);
        const today = new Date(); today.setHours(0,0,0,0);
        return selected >= today;
      }, msg: 'Please select a future date' },
      message: { el: $('#message'), validate: v => v.trim().length >= 20, msg: 'Please provide a brief project description (min 20 characters)' }
    };

    function showError(field, message) {
      const group = field.el.closest('.form-group');
      const errorEl = group.querySelector('.error-msg');
      field.el.setAttribute('aria-invalid', 'true');
      errorEl.textContent = message;
      errorEl.style.opacity = '1';
      group.classList.add('error');
    }

    function clearError(field) {
      const group = field.el.closest('.form-group');
      const errorEl = group.querySelector('.error-msg');
      field.el.removeAttribute('aria-invalid');
      errorEl.textContent = '';
      errorEl.style.opacity = '0';
      group.classList.remove('error');
    }

    function validateField(key) {
      const field = fields[key];
      if (field.validate(field.el.value)) {
        clearError(field);
        return true;
      } else {
        showError(field, field.msg);
        return false;
      }
    }

    // Real-time validation on blur
    Object.keys(fields).forEach(key => {
      fields[key].el.addEventListener('blur', () => validateField(key));
      fields[key].el.addEventListener('input', () => {
        if (fields[key].el.getAttribute('aria-invalid') === 'true') validateField(key);
      });
      fields[key].el.addEventListener('focus', () => audioEngine.hover());
    });

    form.addEventListener('submit', e => {
      e.preventDefault();
      audioEngine.click();

      let allValid = true;
      Object.keys(fields).forEach(key => { if (!validateField(key)) allValid = false; });

      if (allValid) {
        const submitBtn = $('.submit-btn');
        const originalText = submitBtn.textContent;
        submitBtn.textContent = 'Sending...';
        submitBtn.disabled = true;

        // Simulate submission
        setTimeout(() => {
          submitBtn.textContent = 'Request Sent ✓';
          submitBtn.style.background = 'var(--c-gold)';
          form.reset();
          setTimeout(() => {
            submitBtn.textContent = originalText;
            submitBtn.style.background = '';
            submitBtn.disabled = false;
          }, 3000);
        }, 1200);
      } else {
        // Focus first invalid
        const firstInvalid = form.querySelector('[aria-invalid="true"]');
        if (firstInvalid) firstInvalid.focus();
      }
    });
  }

  // ============================================================
  // NAVIGATION & SMOOTH SCROLL
  // ============================================================
  function initNavigation() {
    const nav = $('.glass-nav');
    const toggle = $('.nav-toggle');
    const links = $('.nav-links');

    // Mobile toggle
    toggle.addEventListener('click', () => {
      links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', links.classList.contains('open'));
      audioEngine.click();
    });

    // Smooth scroll for nav links
    $$('.nav-links a').forEach(link => {
      link.addEventListener('click', e => {
        e.preventDefault();
        const target = $(link.getAttribute('href'));
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          links.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        }
        audioEngine.click();
      });
      link.addEventListener('mouseenter', () => audioEngine.hover());
    });

    // CTA button
    $('.cta-btn')?.addEventListener('click', e => {
      e.preventDefault();
      $('#projects')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      audioEngine.click();
    });
    $('.cta-btn')?.addEventListener('mouseenter', () => audioEngine.hover());

    // Nav background on scroll
    let lastScroll = 0;
    window.addEventListener('scroll', () => {
      const scrolled = window.scrollY > 20;
      nav.style.background = scrolled ? 'rgba(10,10,10,0.85)' : 'var(--c-glass-bg)';
      nav.style.borderBottomColor = scrolled ? 'rgba(212,182,106,0.2)' : 'rgba(255,255,255,0.1)';
    }, { passive: true });
  }

  // ============================================================
  // YEAR IN FOOTER
  // ============================================================
  $('#year').textContent = new Date().getFullYear();

  // ============================================================
  // INITIALIZATION
  // ============================================================
  const audioEngine = new AudioEngine();

  // Wait for Three.js to be ready
  function initApp() {
    if (typeof THREE === 'undefined') {
      setTimeout(initApp, 50);
      return;
    }

    // Initialize all modules
    window.sceneManager = new SceneManager();
    initScrollReveals();
    initCardTilt();
    initModal();
    initFormValidation();
    initNavigation();

    // Hero content entrance animation
    requestAnimationFrame(() => {
      $$('.hero-content > *').forEach((el, i) => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'opacity 0.9s cubic-bezier(0.16,1,0.3,1), transform 0.9s cubic-bezier(0.16,1,0.3,1)';
        setTimeout(() => {
          el.style.opacity = '1';
          el.style.transform = 'translateY(0)';
        }, 200 + i * 150);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();