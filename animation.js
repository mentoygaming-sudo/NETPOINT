// Net Point - 3D Background Animation
(function () {
    'use strict';

    // Configuration
    const CONFIG = {
        particleCount: 100,
        connectionDistance: 150,
        mouseDistance: 200,
        particleColor: 0x0EA5E9, // Primary Cyan
        lineColor: 0x0EA5E9,
        particleSize: 2
    };

    // State
    let scene, camera, renderer;
    let particles, particleSystem;
    let linesGeometry, linesMaterial, linesMesh;
    let mouse = new THREE.Vector2();
    let container;

    // Initialize
    function init() {
        container = document.getElementById('canvas-container');
        if (!container) return;

        // Create Scene
        scene = new THREE.Scene();
        // Add some fog for depth
        scene.fog = new THREE.FogExp2(0x020617, 0.002);

        // Create Camera
        camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 1, 1000);
        camera.position.z = 400;

        // Create Renderer
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setPixelRatio(window.devicePixelRatio);
        renderer.setSize(window.innerWidth, window.innerHeight);
        container.appendChild(renderer.domElement);

        // Create Particles
        createParticles();

        // Create Lines
        createLines();

        // Event Listeners
        window.addEventListener('resize', onWindowResize, false);
        document.addEventListener('mousemove', onMouseMove, false);

        // Start Animation Loop
        animate();
    }

    // Create Particles
    function createParticles() {
        particles = [];
        const geometry = new THREE.BufferGeometry();
        const positions = [];

        for (let i = 0; i < CONFIG.particleCount; i++) {
            const x = Math.random() * 1000 - 500;
            const y = Math.random() * 1000 - 500;
            const z = Math.random() * 1000 - 500;

            particles.push({
                x: x, y: y, z: z,
                vx: (Math.random() - 0.5) * 0.5,
                vy: (Math.random() - 0.5) * 0.5,
                vz: (Math.random() - 0.5) * 0.5
            });

            positions.push(x, y, z);
        }

        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

        const material = new THREE.PointsMaterial({
            color: CONFIG.particleColor,
            size: CONFIG.particleSize,
            transparent: true,
            opacity: 0.8
        });

        particleSystem = new THREE.Points(geometry, material);
        scene.add(particleSystem);
    }

    // Create Lines
    function createLines() {
        linesGeometry = new THREE.BufferGeometry();
        linesMaterial = new THREE.LineBasicMaterial({
            color: CONFIG.lineColor,
            transparent: true,
            opacity: 0.15
        });

        linesMesh = new THREE.LineSegments(linesGeometry, linesMaterial);
        scene.add(linesMesh);
    }

    // Mouse Move Handler
    function onMouseMove(event) {
        mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    }

    // Resize Handler
    function onWindowResize() {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }

    // Animation Loop
    function animate() {
        requestAnimationFrame(animate);

        render();
    }

    // Render Frame
    function render() {
        const positions = particleSystem.geometry.attributes.position.array;
        const linePositions = [];

        // Rotate the entire system slowly
        particleSystem.rotation.y += 0.001;
        linesMesh.rotation.y += 0.001;

        // Update particles
        for (let i = 0; i < CONFIG.particleCount; i++) {
            const particle = particles[i];

            // Update position
            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.z += particle.vz;

            // Boundary check - bounce back
            if (particle.x < -500 || particle.x > 500) particle.vx *= -1;
            if (particle.y < -500 || particle.y > 500) particle.vy *= -1;
            if (particle.z < -500 || particle.z > 500) particle.vz *= -1;

            // Update geometry
            positions[i * 3] = particle.x;
            positions[i * 3 + 1] = particle.y;
            positions[i * 3 + 2] = particle.z;

            // Interactive effect with mouse
            // Simple parallax or attraction could be added here if desired
        }

        particleSystem.geometry.attributes.position.needsUpdate = true;

        // Update lines - connect close particles
        let numConnected = 0;
        for (let i = 0; i < CONFIG.particleCount; i++) {
            for (let j = i + 1; j < CONFIG.particleCount; j++) {
                const p1 = particles[i];
                const p2 = particles[j];

                const dx = p1.x - p2.x;
                const dy = p1.y - p2.y;
                const dz = p1.z - p2.z;
                const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

                if (dist < CONFIG.connectionDistance) {
                    linePositions.push(p1.x, p1.y, p1.z);
                    linePositions.push(p2.x, p2.y, p2.z);
                    numConnected++;
                }
            }
        }

        linesGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));

        renderer.render(scene, camera);
    }

    // Initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
