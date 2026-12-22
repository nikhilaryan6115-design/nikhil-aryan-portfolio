(() => {
    "use strict";

    // Disable only on true touch-only devices or reduced-motion preference
    const isTouchOnly = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (isTouchOnly || prefersReducedMotion) {
        return;
    }

    const hero = document.getElementById("home") || document.querySelector(".hero");
    const canvas = document.getElementById("hero-reveal-canvas");
    const typewriterEl = document.querySelector(".typewriter-text");

    if (!hero || !canvas) {
        console.warn("[hero-reveal] Missing hero section or #hero-reveal-canvas element.");
        return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
        console.warn("[hero-reveal] Could not initialize 2D canvas context.");
        return;
    }

    // Offscreen buffers:
    // - maskCanvas: fresh crisp metaball/glass-wipe alpha mask rebuilt every frame (zero smudge!)
    // - imageCanvas: pre-scaled object-fit: cover hero photo + left-to-right readability gradient
    const maskCanvas = document.createElement("canvas");
    const maskCtx = maskCanvas.getContext("2d");
    const imageCanvas = document.createElement("canvas");
    const imageCtx = imageCanvas.getContext("2d");

    if (!maskCtx || !imageCtx) {
        return;
    }

    // Optional role-synced images: if you later drop `assets/cricket-reveal.webp`
    // into `assets/`, it automatically swaps when the headline rotates to "Cricketer".
    const REVEAL_IMAGE_MAP = {
        default: "assets/max-hero.jpg",
        "Developer": "assets/max-hero.jpg",
        "Tech Enthusiast": "assets/max-hero.jpg",
        "F1 Fan": "assets/max-hero.jpg",
        "Cricketer": "assets/cricket-reveal.webp",
    };

    const imageCache = new Map();
    let activeRole = "default";
    let activeImage = null;

    let width = 0;
    let height = 0;
    let dpr = 1;

    // Smooth cursor lerp & timestamped crisp trail state
    let pointerInside = false;
    let hasPointer = false;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let prevX = 0;
    let prevY = 0;

    // Each trail point: { x, y, r, born }
    let trailPoints = [];
    let rafId = null;
    let lastTime = 0;
    let lastRoleCheck = 0;

    // Crisp wipe tuning
    const TRAIL_LIFE_MS = 1400;   // Smooth fade back to #0a0a0a over ~1.4 seconds
    const LERP_SPEED = 14;        // Responsive, silky pointer lag
    const BASE_RADIUS = 175;      // ~52% larger wipe core radius so Max & the RB16B read clearly
    const MAX_RADIUS_BOOST = 45;  // Subtle growth on fast sweeps
    const EDGE_FEATHER = 12;      // Tight, crisp feathered edge (no smudge/blur)
    const FOCAL_X = 0.5;          // Balanced framing: Max (left), Etihad/sparks, Honda wing (right)
    const FOCAL_Y = 0.45;
    const MAX_POINTS = 140;       // Cap trail length for rock-solid 60fps+

    function loadRevealImage(src) {
        if (imageCache.has(src)) {
            return Promise.resolve(imageCache.get(src));
        }

        return new Promise((resolve) => {
            const img = new Image();
            // Do NOT set crossOrigin so local file:// images load cleanly without CORS tainting errors.
            img.decoding = "async";

            const handleLoad = () => {
                imageCache.set(src, img);
                resolve(img);
            };

            const handleError = () => {
                imageCache.set(src, null);
                if (src === REVEAL_IMAGE_MAP.default) {
                    console.error(`[hero-reveal] Failed to load reveal image: ${src}`);
                }
                resolve(null);
            };

            img.onload = handleLoad;
            img.onerror = handleError;
            img.src = src;

            if (img.complete) {
                if (img.naturalWidth > 0) {
                    handleLoad();
                } else {
                    handleError();
                }
            }
        });
    }

    function resolveImageForRole(role) {
        const primarySrc = REVEAL_IMAGE_MAP[role] || REVEAL_IMAGE_MAP.default;
        const primary = imageCache.get(primarySrc);
        if (primary) {
            return primary;
        }
        return imageCache.get(REVEAL_IMAGE_MAP.default) || null;
    }

    function renderImageBuffer() {
        if (width === 0 || height === 0) {
            return;
        }

        imageCtx.globalCompositeOperation = "source-over";
        imageCtx.clearRect(0, 0, width, height);

        if (!activeImage || activeImage.naturalWidth === 0) {
            return;
        }

        const iw = activeImage.naturalWidth;
        const ih = activeImage.naturalHeight;

        // object-fit: cover logic — preserves aspect ratio with zero distortion on resize
        const scale = Math.max(width / iw, height / ih);
        const drawW = iw * scale;
        const drawH = ih * scale;
        const offsetX = (width - drawW) * FOCAL_X;
        const offsetY = (height - drawH) * FOCAL_Y;

        imageCtx.drawImage(activeImage, offsetX, offsetY, drawW, drawH);

        // Subtle dark gradient only on the far left behind the hero text; right half stays clear & punchy
        const readabilityGrad = imageCtx.createLinearGradient(0, 0, width, 0);
        readabilityGrad.addColorStop(0, "rgba(10, 10, 10, 0.72)");
        readabilityGrad.addColorStop(0.28, "rgba(10, 10, 10, 0.34)");
        readabilityGrad.addColorStop(0.48, "rgba(10, 10, 10, 0)");
        readabilityGrad.addColorStop(1, "rgba(10, 10, 10, 0)");
        imageCtx.fillStyle = readabilityGrad;
        imageCtx.fillRect(0, 0, width, height);
    }

    function syncRoleImage(now) {
        if (!typewriterEl || now - lastRoleCheck < 250) {
            return;
        }
        lastRoleCheck = now;

        const raw = window.getComputedStyle(typewriterEl, "::after").content;
        const role = raw ? raw.replace(/^["']|["']$/g, "").trim() : "default";

        if (role && role !== activeRole) {
            activeRole = role;
            const nextImage = resolveImageForRole(role);
            if (nextImage !== activeImage) {
                activeImage = nextImage;
                renderImageBuffer();
            }
        }
    }

    function resize() {
        width = Math.max(1, hero.offsetWidth || Math.round(hero.getBoundingClientRect().width));
        height = Math.max(1, hero.offsetHeight || Math.round(hero.getBoundingClientRect().height));
        dpr = Math.min(window.devicePixelRatio || 1, 2);

        // Explicit pixel attributes synced to hero dimensions (avoid default 300x150)
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        maskCanvas.width = Math.round(width * dpr);
        maskCanvas.height = Math.round(height * dpr);
        maskCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        imageCanvas.width = Math.round(width * dpr);
        imageCanvas.height = Math.round(height * dpr);
        imageCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        renderImageBuffer();
    }

    function addTrailSegment(fromX, fromY, toX, toY, speed, now) {
        const dx = toX - fromX;
        const dy = toY - fromY;
        const dist = Math.hypot(dx, dy);
        const radius = BASE_RADIUS + Math.min(MAX_RADIUS_BOOST, speed * 1.1);
        const stepSize = Math.max(10, radius * 0.24);
        const steps = Math.max(1, Math.ceil(dist / stepSize));

        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            trailPoints.push({
                x: fromX + dx * t,
                y: fromY + dy * t,
                r: radius,
                born: now,
            });
        }

        if (trailPoints.length > MAX_POINTS) {
            trailPoints = trailPoints.slice(trailPoints.length - MAX_POINTS);
        }
    }

    function drawCrispMask(now) {
        maskCtx.globalCompositeOperation = "source-over";
        maskCtx.clearRect(0, 0, width, height);

        // Drop expired points cleanly (no murky residual pixels!)
        trailPoints = trailPoints.filter((pt) => now - pt.born < TRAIL_LIFE_MS);

        if (trailPoints.length === 0) {
            return false;
        }

        // Paint each circle oldest -> newest with a solid core and tight ~10px edge falloff.
        // Using source-over + alpha per stamp keeps the active head razor-sharp while the tail fades smoothly.
        for (let i = 0; i < trailPoints.length; i++) {
            const pt = trailPoints[i];
            const ageRatio = Math.min(1, (now - pt.born) / TRAIL_LIFE_MS);
            const life = 1 - ageRatio;
            // Smooth cubic fade out — holds crisp near the cursor, then clears cleanly to 0
            const alpha = Math.pow(life, 1.55);
            const r = pt.r * (0.72 + 0.28 * life);
            const innerR = Math.max(0, r - EDGE_FEATHER);

            const grad = maskCtx.createRadialGradient(pt.x, pt.y, innerR, pt.x, pt.y, r);
            grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
            grad.addColorStop(1, "rgba(255, 255, 255, 0)");

            maskCtx.fillStyle = grad;
            maskCtx.beginPath();
            maskCtx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
            maskCtx.fill();
        }

        return true;
    }

    function render(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;

        syncRoleImage(now);

        if (hasPointer) {
            const lerp = 1 - Math.exp(-dt * LERP_SPEED);
            prevX = currentX;
            prevY = currentY;
            currentX += (targetX - currentX) * lerp;
            currentY += (targetY - currentY) * lerp;

            const speed = Math.hypot(currentX - prevX, currentY - prevY);
            if (pointerInside || speed > 0.4) {
                addTrailSegment(prevX, prevY, currentX, currentY, speed, now);
            }
        }

        const hasMask = drawCrispMask(now);

        // Reset composite mode every frame before compositing the razor-sharp image through the mask
        ctx.globalCompositeOperation = "source-over";
        ctx.clearRect(0, 0, width, height);

        if (hasMask && activeImage) {
            ctx.drawImage(maskCanvas, 0, 0, width, height);
            ctx.globalCompositeOperation = "source-in";
            ctx.drawImage(imageCanvas, 0, 0, width, height);
            ctx.globalCompositeOperation = "source-over";
        }

        if (!pointerInside && !hasMask) {
            rafId = null;
            lastTime = 0;
            return;
        }

        rafId = window.requestAnimationFrame(render);
    }

    function ensureLoop() {
        if (!rafId) {
            lastTime = 0;
            rafId = window.requestAnimationFrame(render);
        }
    }

    function handleMouseMove(event) {
        const rect = hero.getBoundingClientRect();
        targetX = event.clientX - rect.left;
        targetY = event.clientY - rect.top;

        if (!hasPointer) {
            hasPointer = true;
            currentX = targetX;
            currentY = targetY;
            prevX = targetX;
            prevY = targetY;
        }

        pointerInside = true;
        ensureLoop();
    }

    function handleMouseLeave() {
        pointerInside = false;
    }

    // Listeners attached to the parent hero section (canvas has pointer-events: none)
    hero.addEventListener("mousemove", handleMouseMove);
    hero.addEventListener("mouseenter", handleMouseMove);
    hero.addEventListener("mouseleave", handleMouseLeave);

    window.addEventListener("resize", resize);
    window.addEventListener("load", resize);

    if (typeof ResizeObserver === "function") {
        new ResizeObserver(resize).observe(hero);
    }

    resize();

    const uniqueSources = [...new Set(Object.values(REVEAL_IMAGE_MAP))];
    Promise.all(uniqueSources.map(loadRevealImage)).then(() => {
        activeImage = resolveImageForRole(activeRole);
        renderImageBuffer();
        if (pointerInside) {
            ensureLoop();
        }
    });
})();

/* ==========================================
   1. LIVE TELEMETRY SCROLL PROGRESS BAR
   ========================================== */
(() => {
    "use strict";
    const bar = document.getElementById("scroll-progress");
    if (!bar) return;

    let ticking = false;
    function updateProgress() {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        const pct = scrollable > 0 ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100)) : 0;
        bar.style.width = `${pct.toFixed(2)}%`;
        ticking = false;
    }

    window.addEventListener(
        "scroll",
        () => {
            if (!ticking) {
                ticking = true;
                window.requestAnimationFrame(updateProgress);
            }
        },
        { passive: true }
    );
    window.addEventListener("resize", updateProgress, { passive: true });
    updateProgress();
})();

/* ==========================================
   2. INTERACTIVE SKILL CHIPS -> PROJECT HIGHLIGHT
   ========================================== */
(() => {
    "use strict";
    const chips = document.querySelectorAll(".skill-chip");
    const cards = document.querySelectorAll("#projects .project-card");
    const filterBar = document.getElementById("skill-filter-bar");
    const filterStatus = document.getElementById("skill-filter-status");
    const resetBtn = document.getElementById("skill-filter-reset");
    const projectsSection = document.getElementById("projects");

    if (!chips.length || !cards.length) return;

    let activeSkill = null;

    function clearFilter() {
        activeSkill = null;
        chips.forEach((chip) => {
            chip.classList.remove("is-active");
            chip.setAttribute("aria-pressed", "false");
        });
        cards.forEach((card) => {
            card.classList.remove("is-match", "is-dimmed");
        });
        if (filterBar) {
            filterBar.hidden = true;
        }
    }

    function applyFilter(skill, label, shouldScroll) {
        activeSkill = skill;
        let matches = 0;

        chips.forEach((chip) => {
            const isSelected = chip.dataset.skill === skill;
            chip.classList.toggle("is-active", isSelected);
            chip.setAttribute("aria-pressed", String(isSelected));
        });

        cards.forEach((card) => {
            const list = (card.dataset.skills || "").split(",").map((s) => s.trim()).filter(Boolean);
            const isMatch = list.includes(skill);
            if (isMatch) matches += 1;
            card.classList.toggle("is-match", isMatch);
            card.classList.toggle("is-dimmed", !isMatch);
        });

        if (filterBar && filterStatus) {
            filterBar.hidden = false;
            filterStatus.textContent = matches > 0
                ? `${matches} project${matches === 1 ? "" : "s"} using ${label}`
                : `No project card tagged with ${label} yet`;
        }

        if (shouldScroll && matches > 0 && projectsSection) {
            projectsSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    chips.forEach((chip) => {
        chip.addEventListener("click", () => {
            const skill = chip.dataset.skill;
            if (!skill) return;
            if (activeSkill === skill) {
                clearFilter();
            } else {
                applyFilter(skill, chip.textContent.trim(), true);
            }
        });
    });

    if (resetBtn) {
        resetBtn.addEventListener("click", clearFilter);
    }
})();

/* ==========================================
   3. LIVE PIT WALL STATUS CLOCK (IST)
   ========================================== */
(() => {
    "use strict";
    const clockEl = document.getElementById("ist-clock");
    if (!clockEl) return;

    const formatter = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
    });

    function tick() {
        clockEl.textContent = formatter.format(new Date());
    }

    tick();
    window.setInterval(tick, 1000);
})();

/* ==========================================
   4. RESUME PREVIEW MODAL (ESC + BACKDROP)
   ========================================== */
(() => {
    "use strict";
    const modal = document.getElementById("resume-modal");
    const openBtn = document.getElementById("open-resume-modal");
    const closeBtn = document.getElementById("close-resume-modal");
    const frame = document.getElementById("resume-modal-frame");

    if (!modal || !openBtn || !closeBtn || !frame) return;

    let lastFocus = null;

    function openModal() {
        lastFocus = document.activeElement;
        if (frame.getAttribute("src") !== "resume.html") {
            frame.setAttribute("src", "resume.html");
        }
        modal.hidden = false;
        document.body.classList.add("modal-open");
        closeBtn.focus();
    }

    function closeModal() {
        if (modal.hidden) return;
        modal.hidden = true;
        document.body.classList.remove("modal-open");
        if (lastFocus && typeof lastFocus.focus === "function") {
            lastFocus.focus();
        }
    }

    openBtn.addEventListener("click", openModal);
    closeBtn.addEventListener("click", closeModal);
    modal.addEventListener("click", (event) => {
        if (event.target.hasAttribute("data-close-modal")) {
            closeModal();
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !modal.hidden) {
            closeModal();
        }
    });
})();

/* ==========================================
   5. SNAPPY SCROLL-REVEAL ANIMATIONS
   ========================================== */
(() => {
    "use strict";
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const targets = document.querySelectorAll(
        ".section-label, .section h2, .about-grid, .pit-wall-status, .project-card, .experience-card, .skill-group, .card, .resume-card, .contact-section .section-text, .contact-section .email-link"
    );

    if (!targets.length) return;

    if (prefersReducedMotion || typeof IntersectionObserver !== "function") {
        targets.forEach((el) => el.classList.add("is-revealed"));
        return;
    }

    // Add subtle stagger delays to cards within each grid container
    const staggerGroups = document.querySelectorAll(".project-list, .experience-grid, .skills-grid, .grid-container");
    staggerGroups.forEach((group) => {
        Array.from(group.children).forEach((child, index) => {
            if (child.matches(".project-card, .experience-card, .skill-group, .card")) {
                child.style.setProperty("--reveal-delay", `${Math.min(index, 5) * 45}ms`);
            }
        });
    });

    targets.forEach((el) => el.classList.add("reveal-item"));

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-revealed");
                    observer.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
    );

    targets.forEach((el) => observer.observe(el));
})();
