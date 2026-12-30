// Lightweight interactive low-poly triangulated mesh background
// Zero dependencies, theme-aware, respects prefers-reduced-motion.

(function initLowPolyBg() {
    const canvas = document.getElementById('lowpoly-bg');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    let points = [];
    let triangles = [];
    let rafId = null;

    const pointer = { x: 0.5, y: 0.35, tx: 0.5, ty: 0.35 };

    function getThemePalette() {
        const light = document.documentElement.getAttribute('data-theme') === 'light';
        if (light) {
            return {
                bg: '#edf1f8',
                base: [226, 232, 244],
                accentA: [99, 102, 241],   // indigo
                accentB: [14, 165, 233],   // sky
                stroke: 'rgba(15, 23, 42, 0.045)'
            };
        }
        return {
            bg: '#080b12',
            base: [15, 21, 36],
            accentA: [79, 70, 229],    // indigo
            accentB: [16, 185, 129],   // emerald/teal
            stroke: 'rgba(148, 163, 184, 0.055)'
        };
    }

    function buildMesh() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const cellSize = width < 640 ? 96 : 128;
        cols = Math.ceil(width / cellSize) + 2;
        rows = Math.ceil(height / cellSize) + 2;
        const stepX = width / (cols - 2);
        const stepY = height / (rows - 2);

        points = [];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const isEdge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
                const jitterX = isEdge ? 0 : (Math.sin(r * 12.9898 + c * 78.233) * 0.5) * stepX * 0.65;
                const jitterY = isEdge ? 0 : (Math.cos(r * 39.3468 + c * 11.135) * 0.5) * stepY * 0.65;
                const baseX = (c - 1) * stepX + jitterX;
                const baseY = (r - 1) * stepY + jitterY;
                points.push({
                    x: baseX,
                    y: baseY,
                    bx: baseX,
                    by: baseY,
                    phase: (r * 0.7 + c * 1.1) % (Math.PI * 2),
                    amp: isEdge ? 0 : 7 + ((r * 7 + c * 13) % 9)
                });
            }
        }

        triangles = [];
        for (let r = 0; r < rows - 1; r++) {
            for (let c = 0; c < cols - 1; c++) {
                const i0 = r * cols + c;
                const i1 = i0 + 1;
                const i2 = i0 + cols;
                const i3 = i2 + 1;
                const shade = ((r * 19 + c * 37) % 100) / 100;
                if ((r + c) % 2 === 0) {
                    triangles.push({ a: i0, b: i1, c: i3, shade });
                    triangles.push({ a: i0, b: i3, c: i2, shade: (shade + 0.31) % 1 });
                } else {
                    triangles.push({ a: i0, b: i1, c: i2, shade });
                    triangles.push({ a: i1, b: i3, c: i2, shade: (shade + 0.27) % 1 });
                }
            }
        }
    }

    function mix(a, b, t) {
        return Math.round(a + (b - a) * t);
    }

    function draw(timeMs) {
        const t = timeMs * 0.00055;
        const pal = getThemePalette();
        const light = document.documentElement.getAttribute('data-theme') === 'light';

        pointer.x += (pointer.tx - pointer.x) * 0.06;
        pointer.y += (pointer.ty - pointer.y) * 0.06;
        const lx = pointer.x * width;
        const ly = pointer.y * height;

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, width, height);

        if (!reduceMotion) {
            for (let i = 0; i < points.length; i++) {
                const p = points[i];
                if (p.amp === 0) continue;
                p.x = p.bx + Math.sin(t + p.phase) * p.amp;
                p.y = p.by + Math.cos(t * 0.85 + p.phase) * p.amp;
            }
        }

        const radius = Math.max(width, height) * 0.62;
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = 0.8;

        for (let i = 0; i < triangles.length; i++) {
            const tri = triangles[i];
            const pa = points[tri.a];
            const pb = points[tri.b];
            const pc = points[tri.c];

            const cx = (pa.x + pb.x + pc.x) / 3;
            const cy = (pa.y + pb.y + pc.y) / 3;
            const dist = Math.hypot(cx - lx, cy - ly);
            const prox = Math.max(0, 1 - dist / radius);
            const glow = prox * prox;

            // Blend base facet shade with pointer-reactive crystal tint
            const facetWave = 0.5 + 0.5 * Math.sin(t * 0.9 + tri.shade * 6.283);
            const mixFactor = glow * (light ? 0.16 : 0.28) + facetWave * (light ? 0.04 : 0.06);
            const tint = tri.shade > 0.52 ? pal.accentA : pal.accentB;

            const delta = (tri.shade - 0.5) * (light ? 16 : 22);
            const r = Math.max(0, Math.min(255, mix(pal.base[0] + delta, tint[0], mixFactor)));
            const g = Math.max(0, Math.min(255, mix(pal.base[1] + delta, tint[1], mixFactor)));
            const b = Math.max(0, Math.min(255, mix(pal.base[2] + delta, tint[2], mixFactor)));

            ctx.fillStyle = `rgb(${r},${g},${b})`;
            ctx.beginPath();
            ctx.moveTo(pa.x, pa.y);
            ctx.lineTo(pb.x, pb.y);
            ctx.lineTo(pc.x, pc.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
    }

    function loop(ts) {
        draw(ts || 0);
        if (!reduceMotion && !document.hidden) {
            rafId = requestAnimationFrame(loop);
        } else {
            rafId = null;
        }
    }

    window.addEventListener('resize', () => {
        buildMesh();
        draw(performance.now());
    });

    window.addEventListener('pointermove', (e) => {
        if (!width || !height) return;
        pointer.tx = e.clientX / width;
        pointer.ty = e.clientY / height;
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !reduceMotion && !rafId) {
            rafId = requestAnimationFrame(loop);
        }
    });

    // Subtle 3D tilt on any floating low-poly hero crystal
    const crystal = document.getElementById('hero-crystal');
    if (crystal && !reduceMotion) {
        window.addEventListener('pointermove', (e) => {
            const nx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
            const ny = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
            crystal.style.transform = `perspective(500px) rotateY(${nx * 18}deg) rotateX(${-ny * 14}deg) translate(${nx * 6}px, ${ny * 5}px)`;
        }, { passive: true });
    }

    buildMesh();
    draw(0);
    if (!reduceMotion) rafId = requestAnimationFrame(loop);
})();
