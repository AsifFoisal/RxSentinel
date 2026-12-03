"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import type * as THREE from "three";
import Link from "next/link";

// Port of Asif's index.html landing: 6 scroll-driven sections with a
// Three.js capsule. Content is aligned to the real project — hero
// stats are the verified Phase 1 counts (26,205 brands / 1,990
// generics / 160,235 interaction pairs), and the CTAs link to the
// dedicated scan page at /scan.
const DOT_LABELS = [
  "Section 1",
  "Section 2",
  "Section 3",
  "Section 4",
  "Section 5",
  "Section 6",
];

export default function LandingPage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const dotsRef = useRef<HTMLElement | null>(null);
  const dotRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const sectionElsRef = useRef<HTMLElement[]>([]);
  const reducedRef = useRef(false);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const progress = progressRef.current;
    const header = headerRef.current;
    const dotsNav = dotsRef.current;
    if (!root || !canvas || !progress || !header || !dotsNav) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    reducedRef.current = reduced;

    const sections = Array.from(
      root.querySelectorAll<HTMLElement>("section[data-scene]"),
    );
    sectionElsRef.current = sections;
    const dots = dotRefs.current;

    /* reveal-on-scroll */
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.2 },
    );
    root.querySelectorAll(".reveal").forEach((el) => io.observe(el));

    /* scroll state */
    let scrollY_ = window.scrollY;
    let anchors: number[] = [];
    let maxScroll = 1;
    let activeIdx = -1;
    const measure = () => {
      anchors = sections.map((s) => s.offsetTop);
      maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
    };
    const onScroll = () => {
      scrollY_ = window.scrollY;
    };
    const onResizeMeasure = () => {
      requestAnimationFrame(measure);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResizeMeasure);
    window.addEventListener("load", measure);
    if (document.fonts?.ready) void document.fonts.ready.then(measure);
    measure();

    /* where are we between sections? → {i, f (smoothstepped)} */
    const sceneState = () => {
      const y = scrollY_;
      let i = 0;
      while (i < anchors.length - 1 && y >= anchors[i + 1]) i++;
      const a = anchors[i];
      const b = anchors[Math.min(i + 1, anchors.length - 1)];
      let f = b > a ? Math.min(1, Math.max(0, (y - a) / (b - a))) : 0;
      f = f * f * (3 - 2 * f); // smoothstep
      return { i, f };
    };

    /* ---------- UI loop (runs even if WebGL fails) ---------- */
    let uiRaf = 0;
    const uiTick = () => {
      const { i, f } = sceneState();
      progress.style.transform = `scaleX(${Math.min(1, scrollY_ / maxScroll)})`;
      header.classList.toggle("scrolled", scrollY_ > 40);
      const idx = Math.min(sections.length - 1, Math.round(i + f));
      if (idx !== activeIdx) {
        activeIdx = idx;
        dots.forEach((d, k) => d?.classList.toggle("on", k === idx));
      }
      uiRaf = requestAnimationFrame(uiTick);
    };
    uiTick();

    /* ---------- 3D ---------- */
    let disposed = false;
    let tickRaf = 0;
    let renderer: import("three").WebGLRenderer | null = null;
    let onResize3d: (() => void) | null = null;
    let onPointerMove: ((e: PointerEvent) => void) | null = null;

    async function init3D(glCanvas: HTMLCanvasElement) {
      const THREE = await import("three");

      /* Keyframes — one per section. Tweak these to choreograph the object.
         p: position [x,y,z] · r: rotation [x,y,z] · s: scale · o: opacity · c: light color */
      const KEYS = [
        { p: [2.7, 0.1, 0.0], r: [0.25, 0.5, -0.6], s: 1.18, o: 1.0, c: 0x2dd4bf }, // hero
        { p: [-2.7, 0.15, 0.3], r: [0.2, -0.7, 0.55], s: 0.95, o: 1.0, c: 0x38bdf8 }, // scan
        { p: [2.8, -0.1, -0.6], r: [0.5, 1.2, -0.35], s: 0.8, o: 1.0, c: 0xa78bfa }, // engine
        { p: [-2.6, 0.0, 0.5], r: [0.15, 0.4, 1.35], s: 1.0, o: 1.0, c: 0xfbbf24 }, // reconciliation
        { p: [2.5, 0.25, 0.0], r: [0.3, -0.9, -0.7], s: 0.92, o: 1.0, c: 0xfb7185 }, // bangla
        { p: [0.0, 0.1, -2.6], r: [0.2, 0.3, -0.5], s: 1.35, o: 0.3, c: 0x34d399 }, // cta (behind text)
      ];

      const renderer_ = new THREE.WebGLRenderer({
        canvas: glCanvas,
        antialias: true,
        alpha: true,
      });
      renderer = renderer_;
      renderer_.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer_.setSize(window.innerWidth, window.innerHeight);
      renderer_.toneMapping = THREE.ACESFilmicToneMapping;
      renderer_.toneMappingExposure = 1.1;

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x070b14, 0.028);
      const camera = new THREE.PerspectiveCamera(
        45,
        window.innerWidth / window.innerHeight,
        0.1,
        100,
      );
      camera.position.set(0, 0, 10);

      /* lights */
      scene.add(new THREE.AmbientLight(0xbfd4ff, 0.55));
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(3, 5, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x7dd3fc, 0.7);
      rim.position.set(-4, 2, -3);
      scene.add(rim);
      const accent = new THREE.PointLight(0x2dd4bf, 40, 0, 2);
      accent.position.set(-4, -2, 3);
      scene.add(accent);

      /* --- the capsule: two-tone via vertex colors --- */
      const group = new THREE.Group(); // scroll choreography
      const pill = new THREE.Group(); // idle spin
      group.add(pill);
      scene.add(group);

      const geo = new THREE.CapsuleGeometry(0.55, 1.15, 8, 28).toNonIndexed();
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const cTop = new THREE.Color(0x14b8a6);
      const cBot = new THREE.Color(0xf2f5fa);
      const tmp = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        tmp.copy(pos.getY(i) >= 0 ? cTop : cBot);
        colors.set([tmp.r, tmp.g, tmp.b], i * 3);
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.15,
        transparent: true,
        opacity: 1,
      });
      pill.add(new THREE.Mesh(geo, mat));

      const seamMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.35,
        transparent: true,
      });
      const seam = new THREE.Mesh(
        new THREE.TorusGeometry(0.552, 0.016, 12, 48),
        seamMat,
      );
      seam.rotation.x = Math.PI / 2;
      pill.add(seam);

      /* orbiting satellites: mini tablet + two spheres */
      const sats: {
        m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        g: THREE.BufferGeometry;
        c: number;
        r: number;
        w: number;
        ph: number;
      }[] = [];
      const satDefs = [
        { g: new THREE.CylinderGeometry(0.16, 0.16, 0.07, 24), c: 0xf2f5fa, r: 1.55, w: 0.7, ph: 0 },
        { g: new THREE.SphereGeometry(0.09, 16, 16), c: 0x38bdf8, r: 1.85, w: -0.5, ph: 2.1 },
        { g: new THREE.SphereGeometry(0.07, 16, 16), c: 0xfbbf24, r: 1.35, w: 0.9, ph: 4.2 },
      ];
      for (const d of satDefs) {
        const m = new THREE.Mesh(
          d.g,
          new THREE.MeshStandardMaterial({
            color: d.c,
            roughness: 0.4,
            transparent: true,
          }),
        );
        group.add(m);
        sats.push({ m, ...d });
      }

      /* drifting particles */
      const N = 260;
      const pGeo = new THREE.BufferGeometry();
      const pArr = new Float32Array(N * 3);
      for (let i = 0; i < N; i++)
        pArr.set(
          [
            (Math.random() - 0.5) * 18,
            (Math.random() - 0.5) * 12,
            (Math.random() - 0.5) * 8 - 2,
          ],
          i * 3,
        );
      pGeo.setAttribute("position", new THREE.BufferAttribute(pArr, 3));
      const points = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({
          color: 0x6ee7d8,
          size: 0.045,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      scene.add(points);

      /* input */
      const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
      onPointerMove = (e: PointerEvent) => {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });

      let mobile = window.innerWidth < 820;
      onResize3d = () => {
        mobile = window.innerWidth < 820;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer_.setSize(window.innerWidth, window.innerHeight);
      };
      window.addEventListener("resize", onResize3d);

      /* helpers */
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const cA = new THREE.Color();
      const cB = new THREE.Color();
      const targetP = new THREE.Vector3();
      const clock = new THREE.Clock();
      let lastY = scrollY_;
      let vel = 0;

      function tick() {
        if (disposed) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;
        const { i, f } = sceneState();
        const A = KEYS[i];
        const B = KEYS[Math.min(i + 1, KEYS.length - 1)];
        const k = reduced ? 1 : 1 - Math.exp(-6 * dt); // frame-rate-independent damping

        /* interpolated keyframe target */
        targetP.set(
          lerp(A.p[0], B.p[0], f),
          lerp(A.p[1], B.p[1], f),
          lerp(A.p[2], B.p[2], f),
        );
        let ts = lerp(A.s, B.s, f);
        let to = lerp(A.o, B.o, f);
        const tr = [
          lerp(A.r[0], B.r[0], f),
          lerp(A.r[1], B.r[1], f),
          lerp(A.r[2], B.r[2], f),
        ];

        /* mobile: dock the capsule above the text, smaller & translucent */
        if (mobile) {
          targetP.x *= 0.18;
          targetP.y += 1.35;
          targetP.z -= 1.2;
          ts *= 0.62;
          to *= 0.55;
        }

        /* scroll-velocity kick + mouse parallax */
        vel = lerp(vel, (scrollY_ - lastY) * 0.002, 0.12);
        lastY = scrollY_;
        mouse.sx = lerp(mouse.sx, mouse.x, 0.06);
        mouse.sy = lerp(mouse.sy, mouse.y, 0.06);
        const px = reduced ? 0 : mouse.sx;
        const py = reduced ? 0 : mouse.sy;

        /* damped follow */
        group.position.lerp(targetP, k);
        group.rotation.x = lerp(group.rotation.x, tr[0] + py * 0.14, k);
        group.rotation.y = lerp(group.rotation.y, tr[1] + px * 0.22, k);
        group.rotation.z = lerp(
          group.rotation.z,
          tr[2] + Math.max(-0.3, Math.min(0.3, vel)),
          k,
        );
        const s = lerp(group.scale.x, ts, k);
        group.scale.setScalar(s);

        mat.opacity = seamMat.opacity = lerp(mat.opacity, to, k);
        if (!reduced) pill.rotation.y += dt * 0.35; // idle spin

        /* accent light color follows the section */
        cA.setHex(A.c);
        cB.setHex(B.c);
        accent.color.lerpColors(cA, cB, f);

        /* satellites + particles */
        for (const s2 of sats) {
          const a = t * s2.w + s2.ph;
          s2.m.position.set(
            Math.cos(a) * s2.r,
            Math.sin(a * 0.7) * 0.5,
            Math.sin(a) * s2.r,
          );
          s2.m.rotation.x = a;
          s2.m.rotation.z = a * 0.5;
          s2.m.material.opacity = mat.opacity * 0.9;
        }
        if (!reduced) points.rotation.y += dt * 0.02;
        points.position.y = -(scrollY_ / maxScroll) * 1.5;

        renderer_.render(scene, camera);
        tickRaf = requestAnimationFrame(tick);
      }
      tick();
    }

    init3D(canvas).catch((err) => {
      console.warn("3D disabled:", err);
      root.classList.add("no3d"); // page stays fully usable without WebGL
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(uiRaf);
      cancelAnimationFrame(tickRaf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResizeMeasure);
      window.removeEventListener("load", measure);
      if (onResize3d) window.removeEventListener("resize", onResize3d);
      if (onPointerMove)
        window.removeEventListener("pointermove", onPointerMove);
      io.disconnect();
      renderer?.dispose();
    };
    // Mount-once: the scene, observers and listeners are set up once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scrollToSection = (i: number) => {
    sectionElsRef.current[i]?.scrollIntoView({
      behavior: reducedRef.current ? "auto" : "smooth",
    });
  };

  return (
    <div className="landing" ref={rootRef}>
      <div id="progress" ref={progressRef} />
      <canvas id="bg" ref={canvasRef} aria-hidden="true" />

      <header className="landing-header" ref={headerRef}>
        <div className="logo">
          💊 Rx<em>Sentinel</em>
        </div>
        <div className="nav-row">
          <Link href="/reconcile" className="landing-nav-link">
            মিলান
          </Link>
          <Link href="/admin" className="landing-nav-link">
            অ্যাডমিন
          </Link>
          <a className="btn solid" href="#cta">
            ডেমো দেখুন
          </a>
        </div>
      </header>

      <nav id="dots" ref={dotsRef} aria-label="Section navigation">
        {DOT_LABELS.map((label, i) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            ref={(el) => {
              dotRefs.current[i] = el;
            }}
            onClick={() => scrollToSection(i)}
          />
        ))}
      </nav>

      <main className="landing-main">
        {/* 0 · HERO */}
        <section
          data-scene
          className="scene"
          style={{ "--acc": "#2dd4bf" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy">
              <div className="ghost en">Rx</div>
              <div className="tag reveal">
                <span className="pulse" /> AI-powered medicine safety ·
                বাংলাদেশ
              </div>
              <h1 className="reveal d1">
                ওষুধ কি সত্যিই <span className="hl">নিরাপদ?</span>
              </h1>
              <p className="sub reveal d2 en">
                Scan any prescription or medicine pack. RxSentinel reads it,
                checks it, and explains it — in simple Bangla anyone can
                understand.
              </p>
              <div className="cta-row reveal d3">
                <Link href="/scan" className="btn solid">
                  স্ক্যান শুরু করুন
                </Link>
                <a className="btn" href="#engine">
                  কীভাবে কাজ করে?
                </a>
              </div>
              <div className="stats reveal d4">
                <div className="stat">
                  <b>26,205</b>
                  <span>ব্র্যান্ড</span>
                </div>
                <div className="stat">
                  <b>1,990</b>
                  <span>জেনেরিক</span>
                </div>
                <div className="stat">
                  <b>160,235</b>
                  <span>ইন্টারঅ্যাকশন পেয়ার</span>
                </div>
              </div>
            </div>
          </div>
          <div className="scroll-hint">
            স্ক্রল করুন
            <br />↓
          </div>
        </section>

        {/* 1 · SCAN */}
        <section
          data-scene
          className="scene right"
          id="scan"
          style={{ "--acc": "#38bdf8" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy">
              <div className="ghost en">01</div>
              <div className="tag reveal">
                <span className="pulse" /> OCR Intake
              </div>
              <h2 className="reveal d1">
                স্ক্যান করলেই <span className="hl">বুঝে নেয়</span>
              </h2>
              <p className="sub reveal d2">
                ছাপা লেখা হোক বা হাতে লেখা প্রেসক্রিপশন — অটো মোড নিজেই
                ঠিক ইঞ্জিন বেছে নেয়, আর শুধু AI মোডে AI সরাসরি পড়ে।
                ক্যামেরা খুললেই স্ক্যান শুরু।
              </p>
              <div className="scanbox reveal d3">
                <div className="laser" />
                <div className="rx">
                  ℞ &nbsp;<b>Napa Extend</b> 665mg — 1+0+1
                  <br />
                  ℞ &nbsp;<b>Seclo</b> 20mg — 1+0+1 (খাওয়ার আগে)
                  <br />
                  ℞ &nbsp;
                  <i style={{ fontFamily: "var(--bn)" }}>
                    মোক্সাসিন ৪০০ …
                  </i>{" "}
                  ✍️
                </div>
                <span className="badge-ocr en">
                  AUTO · PaddleOCR → Vision LLM (&lt;0.7)
                </span>
              </div>
              <div className="cta-row reveal d4" style={{ marginTop: 18 }}>
                <Link href="/scan" className="btn solid">
                  স্ক্যান করুন
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 2 · SAFETY ENGINE */}
        <section
          data-scene
          className="scene"
          id="engine"
          style={{ "--acc": "#a78bfa" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy" style={{ maxWidth: 640 }}>
              <div className="ghost en">02</div>
              <div className="tag reveal">
                <span className="pulse" /> Safety Engine
              </div>
              <h2 className="reveal d1">
                ৪টি সেফটি চেক, <span className="hl">একসাথে</span>
              </h2>
              <p className="sub reveal d2">
                প্রতিটি স্ক্যানে চারটি চেক চলে — ফলাফল এক নজরে: High ·
                Warning · Unknown · Low.
              </p>
              <div className="grid">
                <div className="card reveal d1">
                  <div className="ico">🧬</div>
                  <h3>ডুপ্লিকেট উপাদান</h3>
                  <p>দুই ব্র্যান্ডে একই জেনেরিক? ধরা পড়ে instantly।</p>
                </div>
                <div className="card reveal d2">
                  <div className="ico">⚡</div>
                  <h3>ড্রাগ ইন্টারঅ্যাকশন</h3>
                  <p>
                    DDInter 2.0 + verified-clear layer. Major / Moderate /
                    Minor.
                  </p>
                </div>
                <div className="card reveal d3">
                  <div className="ico">⚖️</div>
                  <h3>দৈনিক ডোজ লোড</h3>
                  <p>মোট ডোজ vs সর্বোচ্চ নিরাপদ মাত্রা — 1+0+1 বুঝে হিসাব।</p>
                </div>
                <div className="card reveal d4">
                  <div className="ico">📅</div>
                  <h3>মেয়াদ ও ব্যাচ</h3>
                  <p>Expired, ৩০ দিনে শেষ, বা অস্পষ্ট মেয়াদ — সবই flag হয়।</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3 · RECONCILIATION */}
        <section
          data-scene
          className="scene right"
          style={{ "--acc": "#fbbf24" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy">
              <div className="ghost en">03</div>
              <div className="tag reveal">
                <span className="pulse" /> Reconciliation
              </div>
              <h2 className="reveal d1">
                প্রেসক্রিপশন <span className="hl">বনাম</span> ফার্মেসি
              </h2>
              <p className="sub reveal d2">
                ডাক্তার যা লিখেছেন, ফার্মেসি যা দিলো — দুই স্ক্যান মিলিয়ে
                দেখা হয়। ভুল ওষুধ খাওয়ার আগেই ধরা পড়ে।
              </p>
              <div className="chips reveal d3">
                <span className="chip ok">✓ Matched</span>
                <span className="chip warn">⇄ Substituted</span>
                <span className="chip bad">⚠ Wrong strength</span>
                <span className="chip bad">✕ Missing</span>
                <span className="chip warn">+ Extra</span>
                <span className="chip warn">Δ Dose difference</span>
              </div>
            </div>
          </div>
        </section>

        {/* 4 · BANGLA RESULTS */}
        <section
          data-scene
          className="scene"
          style={{ "--acc": "#fb7185" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy">
              <div className="ghost en">04</div>
              <div className="tag reveal">
                <span className="pulse" /> Simple Bangla
              </div>
              <h2 className="reveal d1">
                ফলাফল <span className="hl">সহজ বাংলায়</span>
              </h2>
              <p className="sub reveal d2">
                এক লাইনে মূল কথা, প্রতিটি finding-এ এক সহজ বাক্য। জটিল
                বিস্তারিত থাকে আড়ালে — চাইলে PDF রিপোর্ট।
              </p>
              <div className="result reveal d3">
                <h3>⚠️ এই দুটি ওষুধ একসাথে খাবেন না</h3>
                <p>
                  একসাথে খেলে ঝুঁকি বাড়তে পারে — খাওয়ার আগে ডাক্তারের
                  পরামর্শ নিন।
                </p>
                <button type="button" className="more">
                  বিস্তারিত দেখুন →
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 5 · CTA */}
        <section
          data-scene
          className="scene center"
          id="cta"
          style={{ "--acc": "#34d399" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy" style={{ maxWidth: 680 }}>
              <div className="tag reveal">
                <span className="pulse" /> RxSentinel
              </div>
              <h2 className="reveal d1">
                স্ক্যান করুন। বুঝে নিন।
                <br />
                <span className="hl">নিরাপদ থাকুন।</span>
              </h2>
              <p className="sub reveal d2">
                আপনার ওষুধের নিরাপত্তা — এখন আপনার হাতে, আপনার ভাষায়।
              </p>
              <div className="cta-row reveal d3">
                <Link href="/scan" className="btn solid">
                  এখনই স্ক্যান করুন
                </Link>
                <a className="btn en" href="#">
                  GitHub
                </a>
              </div>
              <footer className="landing-footer reveal d4">
                RxSentinel · Built with 💊 for Bangladesh · Data: Kaggle
                Global Medicine Directory + DDInter 2.0
              </footer>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
