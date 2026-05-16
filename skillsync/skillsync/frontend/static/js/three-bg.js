/**
 * SKILLSYNC — High-Fidelity 3D Interactive Background
 * Features highly responsive mouse-tracking parallax,
 * glowing network paths, and dynamic orbital objects.
 */

(function () {
    'use strict';

    // ── Configuration ──────────────────────────────────────
    const CONFIG = {
        particleCount: 120, // Increased for a denser network
        connectionDistance: 3.5,
        particleSize: 0.04,
        fieldWidth: 20,
        fieldHeight: 14,
        fieldDepth: 12,
        rotationSpeed: 0.0003,
        floatSpeed: 0.0008,
        mouseInfluence: 4.5, // Increased significantly for strong mouse parallax
        colors: {
            primary: 0x4F46E5,     // Indigo
            secondary: 0xEC4899,   // Pink
            accent: 0x8B5CF6,      // Purple
            background: 0x0F172A,  // Dark slate
        },
        // Geometric shapes that orbit slowly and react to mouse
        shapes: [
            { type: 'icosahedron', radius: 1.2, detail: 1 },
            { type: 'octahedron', radius: 0.8, detail: 0 },
            { type: 'torusKnot', radius: 0.7, tube: 0.2, segments: 100, radialSegments: 16, p: 2, q: 3 },
            { type: 'icosahedron', radius: 0.6, detail: 0 }, // Added one more for depth
        ],
    };

    // ── State ──────────────────────────────────────────────
    let scene, camera, renderer, animationId;
    let particles, particlePositions, particleVelocities;
    let linesMesh, linesGeometry, linesPositions, linesColors;
    let geometricShapes = [];

    // Smooth mouse interpolation
    let mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    let time = 0;

    // A group to hold everything so we can rotate the entire universe with the mouse
    let universeGroup;

    // ── Initialization ─────────────────────────────────────
    function init() {
        const canvas = document.getElementById('three-bg-canvas');
        if (!canvas) return;

        // Scene setup
        scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(CONFIG.colors.background, 0.04);

        universeGroup = new THREE.Group();
        scene.add(universeGroup);

        // Camera setup
        camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            100
        );
        camera.position.z = 12;

        // Renderer setup
        renderer = new THREE.WebGLRenderer({
            canvas: canvas,
            antialias: true,
            alpha: true,
        });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setClearColor(CONFIG.colors.background, 1);

        createParticles();
        createLines();
        createGeometricShapes();
        createAmbientLights();

        // Events Listeners
        window.addEventListener('resize', onResize, false);
        window.addEventListener('mousemove', onMouseMove, false);
        // Touch support for mobile interaction
        window.addEventListener('touchmove', onTouchMove, { passive: true });

        // Enter animation
        universeGroup.position.y = -5;
        universeGroup.scale.set(0.8, 0.8, 0.8);

        animate();
    }

    // ── Create Particles ───────────────────────────────────
    function createParticles() {
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(CONFIG.particleCount * 3);
        const colors = new Float32Array(CONFIG.particleCount * 3);
        const sizes = new Float32Array(CONFIG.particleCount);

        particlePositions = [];
        particleVelocities = [];

        const colorPrimary = new THREE.Color(CONFIG.colors.primary);
        const colorAccent = new THREE.Color(CONFIG.colors.accent);
        const colorSecondary = new THREE.Color(CONFIG.colors.secondary);
        const palette = [colorPrimary, colorAccent, colorSecondary];

        for (let i = 0; i < CONFIG.particleCount; i++) {
            const x = (Math.random() - 0.5) * CONFIG.fieldWidth;
            const y = (Math.random() - 0.5) * CONFIG.fieldHeight;
            const z = (Math.random() - 0.5) * CONFIG.fieldDepth;

            positions[i * 3] = x;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = z;

            particlePositions.push({ x, y, z });

            // Give particles a bit more inherent velocity
            particleVelocities.push({
                x: (Math.random() - 0.5) * 0.015,
                y: (Math.random() - 0.5) * 0.015,
                z: (Math.random() - 0.5) * 0.01,
            });

            const color = palette[Math.floor(Math.random() * palette.length)];
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;

            sizes[i] = CONFIG.particleSize + Math.random() * 0.03; // More varied size
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        // Pulsing glowing dots shader
        const material = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
            },
            vertexShader: `
                attribute float size;
                varying vec3 vColor;
                uniform float uTime;
                void main() {
                    vColor = color;
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    float pulse = 1.0 + 0.5 * sin(uTime * 3.0 + position.y * 5.0);
                    gl_PointSize = size * 350.0 * pulse / -mvPosition.z;
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                varying vec3 vColor;
                void main() {
                    float dist = length(gl_PointCoord - vec2(0.5));
                    if (dist > 0.5) discard;
                    float glow = 1.0 - smoothstep(0.0, 0.5, dist);
                    glow = pow(glow, 1.2); 
                    gl_FragColor = vec4(vColor, glow);
                }
            `,
            transparent: true,
            depthWrite: false,
            vertexColors: true,
            blending: THREE.AdditiveBlending, // Makes intersections bright!
        });

        particles = new THREE.Points(geometry, material);
        universeGroup.add(particles);
    }

    // ── Create Lines (connections) ─────────────────────────
    function createLines() {
        const maxLines = CONFIG.particleCount * CONFIG.particleCount;
        linesPositions = new Float32Array(maxLines * 6);
        linesColors = new Float32Array(maxLines * 6);

        linesGeometry = new THREE.BufferGeometry();
        linesGeometry.setAttribute('position', new THREE.BufferAttribute(linesPositions, 3).setUsage(THREE.DynamicDrawUsage));
        linesGeometry.setAttribute('color', new THREE.BufferAttribute(linesColors, 3).setUsage(THREE.DynamicDrawUsage));

        const material = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.5, // Brighter lines
            depthWrite: false,
            blending: THREE.AdditiveBlending, // Additive blending for gorgeous glowing intersections
        });

        linesMesh = new THREE.LineSegments(linesGeometry, material);
        universeGroup.add(linesMesh);
    }

    // ── Create Geometric Shapes ────────────────────────────
    function createGeometricShapes() {
        const shapeConfigs = CONFIG.shapes;
        const colorValues = [CONFIG.colors.primary, CONFIG.colors.secondary, CONFIG.colors.accent, CONFIG.colors.primary];

        shapeConfigs.forEach((cfg, index) => {
            let geometry;
            switch (cfg.type) {
                case 'icosahedron':
                    geometry = new THREE.IcosahedronGeometry(cfg.radius, cfg.detail);
                    break;
                case 'octahedron':
                    geometry = new THREE.OctahedronGeometry(cfg.radius, cfg.detail);
                    break;
                case 'torusKnot':
                    geometry = new THREE.TorusKnotGeometry(cfg.radius, cfg.tube, cfg.segments, cfg.radialSegments, cfg.p, cfg.q);
                    break;
            }

            // A glowing wireframe material combined with a soft inner core
            const material = new THREE.MeshPhysicalMaterial({
                color: colorValues[index % colorValues.length],
                emissive: colorValues[index % colorValues.length],
                emissiveIntensity: 0.4,
                wireframe: true,
                transparent: true,
                opacity: 0.6,
                roughness: 0.2,
                metalness: 0.8,
            });

            const mesh = new THREE.Mesh(geometry, material);

            const angle = (index / shapeConfigs.length) * Math.PI * 2;
            const radius = 4 + index * 1.5;
            mesh.position.set(
                Math.cos(angle) * radius,
                Math.sin(angle) * 3,
                -2 - index * 1.5
            );

            mesh.userData = {
                rotSpeed: {
                    x: 0.005 + Math.random() * 0.005,
                    y: 0.005 + Math.random() * 0.005,
                    z: 0.005 + Math.random() * 0.005,
                },
                floatOffset: Math.random() * Math.PI * 2,
                orbitAngle: angle,
                orbitRadius: radius,
                orbitSpeed: 0.0005 + Math.random() * 0.0008,
                baseY: mesh.position.y,
                mouseMultiplier: 1.5 + Math.random() * 2 // Different shapes react faster to mouse
            };

            geometricShapes.push(mesh);
            universeGroup.add(mesh);
        });
    }

    // ── Ambient & Moving Lights ────────────────────────────
    function createAmbientLights() {
        const ambient = new THREE.AmbientLight(0xffffff, 0.4);
        scene.add(ambient);

        const point1 = new THREE.PointLight(CONFIG.colors.primary, 2.0, 40);
        point1.position.set(10, 10, 10);
        universeGroup.add(point1);

        const point2 = new THREE.PointLight(CONFIG.colors.secondary, 2.0, 40);
        point2.position.set(-10, -10, 5);
        universeGroup.add(point2);

        // A dynamic spotlight that follows the mouse!
        universeGroup.userData.mouseLight = new THREE.PointLight(CONFIG.colors.accent, 3.0, 30);
        universeGroup.add(universeGroup.userData.mouseLight);
    }

    // ── Animation Loop ─────────────────────────────────────
    function animate() {
        animationId = requestAnimationFrame(animate);
        time += 0.015; // Faster global time

        // Very snappy mouse interpolation - this makes it highly responsive!
        // Changed lerp factor from 0.05 to 0.15 for faster tracking
        mouse.x += (mouse.targetX - mouse.x) * 0.15;
        mouse.y += (mouse.targetY - mouse.y) * 0.15;

        // Smooth entry animation for the universe group on load
        if (universeGroup.position.y < 0) {
            universeGroup.position.y += (0 - universeGroup.position.y) * 0.05;
        }
        if (universeGroup.scale.x < 1) {
            const ls = universeGroup.scale.x + (1 - universeGroup.scale.x) * 0.05;
            universeGroup.scale.set(ls, ls, ls);
        }

        updateParticles();
        updateLines();
        updateShapes();

        // 1. ROTATE THE WHOLE UNIVERSE based on mouse
        universeGroup.rotation.y = mouse.x * 0.5; // Rotate left/right
        universeGroup.rotation.x = -mouse.y * 0.3; // Tilt up/down

        // 2. PARALLAX CAMERA based on mouse
        camera.position.x += (mouse.x * CONFIG.mouseInfluence - camera.position.x) * 0.1;
        camera.position.y += (mouse.y * CONFIG.mouseInfluence - camera.position.y) * 0.1;
        camera.lookAt(0, 0, 0);

        // 3. MOVE MOUSE LIGHT
        if (universeGroup.userData.mouseLight) {
            universeGroup.userData.mouseLight.position.x = mouse.x * 10;
            universeGroup.userData.mouseLight.position.y = mouse.y * 10;
            universeGroup.userData.mouseLight.position.z = 5;
        }

        // Update shader time
        if (particles && particles.material.uniforms) {
            particles.material.uniforms.uTime.value = time;
        }

        renderer.render(scene, camera);
    }

    // ── Update Particles ───────────────────────────────────
    function updateParticles() {
        const positions = particles.geometry.attributes.position.array;
        const hw = CONFIG.fieldWidth / 2;
        const hh = CONFIG.fieldHeight / 2;
        const hd = CONFIG.fieldDepth / 2;

        for (let i = 0; i < CONFIG.particleCount; i++) {
            const vel = particleVelocities[i];
            const pp = particlePositions[i];

            // Natural drift + a slight swirl around the center
            const distFromCenter = Math.sqrt(pp.x * pp.x + pp.z * pp.z);
            const swirlInfluence = 0.005 / (distFromCenter + 1);

            pp.x += vel.x - pp.z * swirlInfluence;
            pp.y += vel.y + Math.cos(time + i * 0.15) * 0.002;
            pp.z += vel.z + pp.x * swirlInfluence;

            // Mouse repulse logic: Particles push away slightly from the mouse cursor line of sight
            /*
            const mProjX = mouse.x * 12;
            const mProjY = mouse.y * 8;
            const dx = pp.x - mProjX;
            const dy = pp.y - mProjY;
            const distSq = dx*dx + dy*dy;
            if(distSq < 10) {
                const force = (10 - distSq) * 0.003;
                pp.x += dx * force;
                pp.y += dy * force;
            }
            */

            // Boundary wrap
            if (pp.x > hw) pp.x = -hw;
            if (pp.x < -hw) pp.x = hw;
            if (pp.y > hh) pp.y = -hh;
            if (pp.y < -hh) pp.y = hh;
            if (pp.z > hd) pp.z = -hd;
            if (pp.z < -hd) pp.z = hd;

            positions[i * 3] = pp.x;
            positions[i * 3 + 1] = pp.y;
            positions[i * 3 + 2] = pp.z;
        }

        particles.geometry.attributes.position.needsUpdate = true;
    }

    // ── Update Lines (connections) ─────────────────────────
    function updateLines() {
        let lineIndex = 0;
        const maxDistSq = CONFIG.connectionDistance * CONFIG.connectionDistance;

        const colorPrimary = new THREE.Color(CONFIG.colors.primary);
        const colorAccent = new THREE.Color(CONFIG.colors.secondary); // Blend with pink for more pop

        for (let i = 0; i < CONFIG.particleCount; i++) {
            for (let j = i + 1; j < CONFIG.particleCount; j++) {
                const pi = particlePositions[i];
                const pj = particlePositions[j];

                const dx = pi.x - pj.x;
                const dy = pi.y - pj.y;
                const dz = pi.z - pj.z;
                const distSq = dx * dx + dy * dy + dz * dz;

                if (distSq < maxDistSq) {
                    const alpha = Math.pow(1.0 - distSq / maxDistSq, 1.5); // Smoother falloff

                    linesPositions[lineIndex * 6] = pi.x;
                    linesPositions[lineIndex * 6 + 1] = pi.y;
                    linesPositions[lineIndex * 6 + 2] = pi.z;
                    linesPositions[lineIndex * 6 + 3] = pj.x;
                    linesPositions[lineIndex * 6 + 4] = pj.y;
                    linesPositions[lineIndex * 6 + 5] = pj.z;

                    const mixColor = colorPrimary.clone().lerp(colorAccent, alpha);
                    // Boosting line brightness
                    const brightness = alpha * 1.5;

                    linesColors[lineIndex * 6] = mixColor.r * brightness;
                    linesColors[lineIndex * 6 + 1] = mixColor.g * brightness;
                    linesColors[lineIndex * 6 + 2] = mixColor.b * brightness;
                    linesColors[lineIndex * 6 + 3] = mixColor.r * brightness;
                    linesColors[lineIndex * 6 + 4] = mixColor.g * brightness;
                    linesColors[lineIndex * 6 + 5] = mixColor.b * brightness;

                    lineIndex++;
                }
            }
        }

        // Clear remaining
        for (let i = lineIndex * 6; i < linesPositions.length; i++) {
            linesPositions[i] = 0;
            linesColors[i] = 0;
        }

        linesGeometry.attributes.position.needsUpdate = true;
        linesGeometry.attributes.color.needsUpdate = true;
        linesGeometry.setDrawRange(0, lineIndex * 2);
    }

    // ── Update Geometric Shapes ────────────────────────────
    function updateShapes() {
        geometricShapes.forEach((mesh) => {
            const d = mesh.userData;

            // Faster Self rotation
            mesh.rotation.x += d.rotSpeed.x + (Math.abs(mouse.x) * 0.01);
            mesh.rotation.y += d.rotSpeed.y + (Math.abs(mouse.y) * 0.01);
            mesh.rotation.z += d.rotSpeed.z;

            // Orbit logic
            d.orbitAngle += d.orbitSpeed;

            // MOVEMENT REACTING TO MOUSE: 
            // Shapes push away slightly in the opposite direction of the mouse
            const pushX = -mouse.x * d.mouseMultiplier;
            const pushY = -mouse.y * d.mouseMultiplier;

            mesh.position.x = Math.cos(d.orbitAngle) * d.orbitRadius + pushX;
            mesh.position.z = Math.sin(d.orbitAngle) * d.orbitRadius - 3;

            // Float up/down + mouse influence
            mesh.position.y = d.baseY + Math.sin(time * 1.5 + d.floatOffset) * 1.2 + pushY;

            // Hover pulsing
            const scale = 1.0 + Math.sin(time * 2.0 + d.floatOffset) * 0.08 + (Math.abs(mouse.x) * 0.1);
            mesh.scale.set(scale, scale, scale);

            // Brighten up when mouse is far towards the edges
            if (mesh.material) {
                mesh.material.emissiveIntensity = 0.4 + (Math.abs(mouse.x) + Math.abs(mouse.y)) * 0.3;
            }
        });
    }

    // ── Event Handlers ─────────────────────────────────────
    function onResize() {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }

    function onMouseMove(event) {
        // Map mouse position to -1 to 1 range
        mouse.targetX = (event.clientX / window.innerWidth) * 2 - 1;
        mouse.targetY = -(event.clientY / window.innerHeight) * 2 + 1;
    }

    function onTouchMove(event) {
        if (event.touches.length > 0) {
            mouse.targetX = (event.touches[0].clientX / window.innerWidth) * 2 - 1;
            mouse.targetY = -(event.touches[0].clientY / window.innerHeight) * 2 + 1;
        }
    }

    // ── Bootstrap ──────────────────────────────────────────
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
