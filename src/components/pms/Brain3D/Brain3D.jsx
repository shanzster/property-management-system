import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import Icon from '../Icon/Icon';
import { layoutBrain, COLORS, ANCHORS, SHORT, nodeById } from './brainLayout';
import BRAIN from '../../../data/brain.json';
import './Brain3D.css';

/* ---------- geometry: a brain you can recognise ---------- */

/**
 * The walkthrough: each step says what the brain is doing and lights the part
 * of it that shows it. `light` is what to select; `ids` lights a hand-picked set.
 */
const LOCKED = BRAIN.nodes.filter((n) => n.lock).map((n) => n.id);
const TOUR = [
  { title: 'What the brain is', light: { reset: true }, body: (c) => [
    `01_BUSINESS BRAIN is one folder in the shared Drive: ${c.files} short markdown files that hold what the business knows. Every AI workspace (Claude, Grok, ChatGPT) reads from it instead of from memory, so every tool starts from the same facts.`,
    'On this map every file is a neuron, placed in the lobe of its folder, and every fibre is one file pointing to another. The signals running along the fibres are decoration, not live traffic.',
  ] },
  { title: 'Every session starts at AGENTS', light: { selected: 'AGENTS.md' }, body: () => [
    'AGENTS.md is read first, every session. It says what the brain is, the read order, the folder map and the rules.',
    'From it fourteen routes run out: one to each folder\u2019s README and one to each of the other control files. Nothing is loaded before this file.',
  ] },
  { title: 'The five control files', light: { region: 'root' }, body: () => [
    'The root holds the files every tool reads first. AGENTS (read first), PROJECTS (which workspace loads what), DRIVE-MAP (where the real files live outside the brain), BRAIN-RULES (file format, lock list, nightly sync, approvals) and ACTIVITY-LOG (the one log every tool writes to).',
    'They sit at the thalamus because everything routes through them.',
  ], files: ['AGENTS.md', 'PROJECTS.md', 'DRIVE-MAP.md', 'BRAIN-RULES.md', 'ACTIVITY-LOG.md'] },
  { title: 'Routes are the read order', light: { links: false }, body: (c) => [
    `A route fibre means \u201cread this next\u201d. AGENTS routes to a folder\u2019s README, and the README routes to the files inside that folder. There are ${c.routes} of them.`,
    'Follow the routes from the middle outward and you have the order any session reads in: AGENTS, PROJECTS, the README of your folder, then its files.',
  ] },
  { title: 'Cross-links are citations', light: { routes: false }, body: (c) => [
    `A cross-link is one file citing another outside the read order, ${c.links} in all. company-overview points to the houses, the entities and the umbrella brand; guest-communication points to the brand files, because a guest reply has to sound like the house.`,
    'Turn them off to see the skeleton, on to see how dense the knowledge is.',
  ] },
  { title: 'Folders are lobes', light: {}, body: () => [
    'Ten folders, each a lobe, each with a README that says what is inside and when to read it. Company and Marketing in the left frontal lobe, Growth in the right, Brand on top, Properties on the right side, Guest experience and Finance at the back, Team and Operations on the left, the Archive in the cerebellum.',
    'Click a lobe label on the brain, or a folder below, to light just that folder.',
  ], regions: true },
  { title: 'One file, read closely', light: { selected: 'altitude-22.md' }, body: () => [
    'Every file carries the same four things: what it is, when to read it, where it came from, and what it links to. altitude-22.md is the lean fact file for the house, synced from the References folder in 03 SOPs & Policies.',
    'company-overview points to it, it points to its own upsell file, and four workspaces load it. The card a tool sees is the one you get when you click a neuron.',
  ] },
  { title: 'Locked files', light: { ids: LOCKED }, body: (c) => [
    `${c.locked} files are locked: only the founders change them. Everything about voice (how-we-talk and the four brand files), the hospitality standard, how the team talks to each other, and the two rule files.`,
    'A tool can read and cite a locked file but never propose an edit to it. Everything else changes through the rules in BRAIN-RULES.',
  ], files: LOCKED },
  { title: 'Projects load a slice', light: { project: 'A22' }, body: () => [
    'Each AI workspace is a project in PROJECTS.md and loads only the files it needs. The Altitude 22 workspace loads twelve: the control files, the house facts and upsells, its brand file and how-we-talk, the guest-experience trio, operations, revenue and campaigns.',
    'Six projects today: General, Marketing, Samaya, Altitude 22, and two still to create, Sylvia St and Acquisitions.',
  ], projects: true },
  { title: 'Changing the brain', light: { selected: 'BRAIN-RULES.md' }, body: () => [
    'Nobody edits a brain file quietly. BRAIN-RULES sets the file format, the lock list, the nightly sync, approvals and the update-line rule. Whatever a tool or a team member does or proposes goes into ACTIVITY-LOG.',
    'The nightly sync reads that log and posts its summary and proposals; what the founders approve becomes a line in decisions-and-lessons, with the date, the reason and who decided.',
  ], files: ['BRAIN-RULES.md', 'ACTIVITY-LOG.md', 'decisions-and-lessons.md'] },
  { title: 'Outside the brain', light: { selected: 'DRIVE-MAP.md' }, body: (c) => [
    `The brain is summaries. The real things, photos, SOPs, contracts, sheets and quotes, live in ${c.external} other Drive folders, and DRIVE-MAP says where each one is.`,
    '03 SOPs & Policies syncs its References into the brain. 10 Finance and 11 Legal & Insurance are owners only.',
  ], external: true },
  { title: 'Using this map', light: { reset: true }, body: () => [
    'Drag to turn, scroll to zoom. Click a neuron for its card, a lobe label for one folder, a project chip for what that workspace loads, or search a file by name. Routes and Cross-links toggle the two kinds of fibre.',
    'Open in Drive on any card takes you to the real file. That is the whole brain.',
  ] },
];

function hemisphere(sign) {
  const g = new THREE.SphereGeometry(1, 96, 64);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i);
    const medialness = Math.max(0, -x * sign); // 0 on the outer face, 1 at the midline
    // gentle gyri folds on the outer face only
    const fold = (1 - medialness) * (0.035 * Math.sin(8 * Math.atan2(z, y) + 3 * x) * Math.cos(5 * y + 2 * z) + 0.02 * Math.sin(11 * z + 4 * x));
    let X = x * 0.6; let Y = y * 0.82; let Z = z * 1.05;
    if (medialness > 0) X = x * 0.6 * (1 - 0.8 * medialness); // flatten toward the midline
    if (Z > 0.6) Y *= 0.9; // frontal lobe rounds down
    if (Z < -0.55) { X *= 0.9; Y *= 0.92; } // occipital lobe narrows
    if (Y < -0.3 && Z > -0.4) Y = Y * 0.75 - 0.04; // flat underside
    const n = 1 + fold;
    p.setXYZ(i, X * n + sign * 0.3, Y * n, Z * n);
  }
  g.computeVertexNormals();
  return g;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const SIZE = { root: 0.07, readme: 0.06, file: 0.048 };
const GLOW = { root: 0.34, readme: 0.26, file: 0.2 };
const PULSES = 18;
const HOME = [0.9, 0.7, 3.9];

/* ---------- the component ---------- */

/**
 * The Business Brain as a brain: every file in 01_BUSINESS BRAIN is a neuron
 * placed in the lobe of its folder, every route and cross-link a fibre with
 * signals running along it. Drag to turn, scroll to zoom, hover for a name,
 * click a file for its card; pick a region or a project to light up only that.
 */
export default function Brain3D({ height = 640 }) {
  const stageRef = useRef(null);
  const sceneRef = useRef(null);
  const labelRefs = useRef(new Map());
  const [selected, setSelected] = useState(null);
  const [hover, setHover] = useState(null);
  const [region, setRegion] = useState(null);
  const [project, setProject] = useState(null);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showLinks, setShowLinks] = useState(true);
  const [spin, setSpin] = useState(true);
  const [query, setQuery] = useState('');
  const [step, setStep] = useState(null); // walkthrough step, null when off
  const L = useMemo(() => layoutBrain(), []);
  const tourIds = step !== null ? TOUR[step].light.ids : null;

  /* which nodes and edges are lit */
  const focus = useMemo(() => {
    let ids = null;
    if (selected) {
      ids = new Set([selected]);
      (L.outOf[selected] ?? []).forEach((e) => ids.add(e.t));
      (L.inOf[selected] ?? []).forEach((e) => ids.add(e.s));
    } else if (project) {
      ids = new Set(L.projects.find((p) => p.tag === project)?.loads ?? []);
    } else if (region) {
      ids = new Set(L.nodes.filter((n) => n.region === region).map((n) => n.id));
    } else if (tourIds) {
      ids = new Set(tourIds);
    }
    const edgeOn = (e) => {
      if (e.type === 'route' && !showRoutes) return false;
      if (e.type === 'link' && !showLinks) return false;
      if (!ids) return true;
      if (selected) return e.s === selected || e.t === selected;
      return ids.has(e.s) && ids.has(e.t);
    };
    return { ids, edgeOn };
  }, [selected, project, region, tourIds, showRoutes, showLinks, L]);

  /* labels drawn as HTML: regions always, plus hovered, selected and its neighbours */
  const labelIds = useMemo(() => {
    const out = new Set();
    if (hover) out.add(hover);
    if (selected) { out.add(selected); (focus.ids ?? []).forEach((id) => out.add(id)); }
    else if (focus.ids && focus.ids.size <= 14) focus.ids.forEach((id) => out.add(id));
    return [...out].slice(0, 12);
  }, [hover, selected, focus]);

  /* ---------- build the scene once ---------- */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    stage.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    camera.position.set(...HOME);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotate = true; controls.autoRotateSpeed = 0.5;
    controls.minDistance = 1.6; controls.maxDistance = 7; controls.enablePan = false;
    let idleAt = 0;
    controls.addEventListener('start', () => { idleAt = Infinity; });
    controls.addEventListener('end', () => { idleAt = performance.now() + 5000; });

    scene.add(new THREE.AmbientLight(0xaab4ff, 0.9));
    scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x1a1e2c, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2.5, 3, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(0x7aa2ff, 2.2); rim.position.set(-3, -1, -3); scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xf07fae, 0.8); rim2.position.set(3, -2, -2); scene.add(rim2);

    /* tissue */
    const tissueMat = new THREE.MeshPhysicalMaterial({ color: 0x7d94d8, emissive: 0x1a2342, emissiveIntensity: 0.8, roughness: 0.45, metalness: 0, transparent: true, opacity: 0.2, side: THREE.FrontSide, depthWrite: false, clearcoat: 0.5, clearcoatRoughness: 0.4 });
    const brain = new THREE.Group();
    const left = hemisphere(-1); const right = hemisphere(1);
    brain.add(new THREE.Mesh(left, tissueMat), new THREE.Mesh(right, tissueMat));
    const cereb = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), tissueMat); cereb.scale.set(0.48, 0.28, 0.36); cereb.position.set(0, -0.64, -0.62); brain.add(cereb);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.4, 24), tissueMat); stem.position.set(0, -0.78, -0.32); stem.rotation.x = -0.3; brain.add(stem);
    // a faint dust of neurons on the outer cortex only
    const dust = (geo, sign) => {
      const src = geo.attributes.position; const nrm = geo.attributes.normal; const pts = [];
      for (let i = 0; i < src.count; i += 3) { if (nrm.getX(i) * sign > -0.15) pts.push(src.getX(i), src.getY(i), src.getZ(i)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      return new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9db4ff, size: 0.013, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    };
    brain.add(dust(left, -1), dust(right, 1));
    // a soft outline so the shape reads even where nothing is lit
    scene.add(brain);

    /* neurons */
    const glow = glowTexture();
    const sphere = new THREE.SphereGeometry(1, 20, 14);
    const nodes = new Map();
    const meshes = [];
    L.nodes.forEach((n) => {
      const [x, y, z] = L.positions.get(n.id);
      const col = new THREE.Color(COLORS[n.region]);
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.3, transparent: true, depthTest: false });
      const mesh = new THREE.Mesh(sphere, mat);
      const s = SIZE[n.kind] ?? SIZE.file; mesh.scale.setScalar(s); mesh.position.set(x, y, z); mesh.userData.id = n.id; mesh.renderOrder = 2;
      const sm = new THREE.SpriteMaterial({ map: glow, color: col, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
      const sp = new THREE.Sprite(sm); sp.scale.setScalar(GLOW[n.kind] ?? GLOW.file); sp.position.copy(mesh.position); sp.renderOrder = 1;
      scene.add(mesh, sp); meshes.push(mesh); nodes.set(n.id, { mesh, glow: sp, mat, sm, n });
    });

    /* fibres */
    const edges = L.edges.map((e) => {
      const a = new THREE.Vector3(...L.positions.get(e.s)); const b = new THREE.Vector3(...L.positions.get(e.t));
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const bulge = mid.clone().normalize().multiplyScalar(e.type === 'link' ? 0.22 : 0.1);
      const curve = new THREE.QuadraticBezierCurve3(a, mid.add(bulge), b);
      const colorOf = e.type === 'route' ? nodeById[e.t]?.region : nodeById[e.s]?.region;
      const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(COLORS[colorOf] ?? '#9aa5b2'), transparent: true, opacity: e.type === 'route' ? 0.4 : 0.2, depthWrite: false, depthTest: false });
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(28)), mat);
      scene.add(line);
      return { e, curve, line, mat, on: true };
    });

    /* signals running along the fibres */
    const white = new THREE.Color(0xffffff);
    const pulses = Array.from({ length: PULSES }, () => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      sp.scale.setScalar(0.05); sp.renderOrder = 3; scene.add(sp);
      return { sp, edge: null, t: Math.random(), speed: 0.25 + Math.random() * 0.35 };
    });
    const pickEdge = () => { const on = edges.filter((x) => x.on && x.line.visible); return on.length ? on[Math.floor(Math.random() * on.length)] : null; };
    pulses.forEach((p) => { p.edge = pickEdge(); });

    /* hover + click */
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2(); let hovered = null; let downAt = null;
    const api = { nodes, edges, controls, camera, spin: true, onHover: null, onSelect: null };
    const pick = (ev) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(meshes, false)[0];
      return hit ? hit.object.userData.id : null;
    };
    const onMove = (ev) => { const id = pick(ev); if (id !== hovered) { hovered = id; renderer.domElement.style.cursor = id ? 'pointer' : 'grab'; api.onHover?.(id); } };
    const onDown = (ev) => { downAt = [ev.clientX, ev.clientY]; };
    const onUp = (ev) => { if (!downAt) return; const moved = Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 5; downAt = null; if (!moved) api.onSelect?.(pick(ev)); };
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.style.cursor = 'grab';

    /* sizing */
    const resize = () => { const w = stage.clientWidth; const h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(stage); resize();

    /* loop */
    sceneRef.current = api;
    const tmp = new THREE.Vector3();
    const project = (x, y, z) => { tmp.set(x, y, z).project(camera); const r = renderer.domElement; return { x: ((tmp.x + 1) / 2) * r.clientWidth, y: ((1 - tmp.y) / 2) * r.clientHeight, behind: tmp.z > 1, depth: tmp.z }; };
    let last = performance.now(); let raf = 0;
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      controls.autoRotate = api.spin && now > idleAt;
      controls.update();
      pulses.forEach((p) => {
        if (!p.edge || !p.edge.on || !p.edge.line.visible) { p.edge = pickEdge(); p.t = 0; }
        if (!p.edge) { p.sp.visible = false; return; }
        p.t += dt * p.speed;
        if (p.t > 1) { p.t = 0; p.edge = pickEdge(); if (!p.edge) { p.sp.visible = false; return; } }
        p.sp.visible = true; p.edge.curve.getPoint(p.t, p.sp.position);
        p.sp.material.color.copy(p.edge.mat.color).lerp(white, 0.5); p.sp.material.opacity = 0.9 * Math.sin(Math.PI * p.t);
      });
      labelRefs.current.forEach((el, k) => {
        const isRegion = k.startsWith('region:');
        const pos = isRegion ? ANCHORS[k.slice(7)] : L.positions.get(k);
        if (!pos || !el) return;
        const pr = project(pos[0], pos[1] + (isRegion ? 0.3 : 0.075), pos[2]);
        el.style.transform = `translate(-50%, -100%) translate(${pr.x.toFixed(1)}px, ${pr.y.toFixed(1)}px)`;
        el.style.opacity = pr.behind ? '0' : String(Math.max(0.55, 1.15 - pr.depth));
      });
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onMove); renderer.domElement.removeEventListener('pointerdown', onDown); renderer.domElement.removeEventListener('pointerup', onUp);
      scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose?.(); m.dispose?.(); }); });
      renderer.dispose(); if (renderer.domElement.parentNode === stage) stage.removeChild(renderer.domElement); sceneRef.current = null;
    };
  }, [L]);

  /* wire React state into the scene */
  useEffect(() => {
    const api = sceneRef.current; if (!api) return;
    api.onHover = (id) => setHover(id);
    api.onSelect = (id) => setSelected((cur) => (id && id !== cur ? id : null));
  }, [L]);
  useEffect(() => { if (sceneRef.current) sceneRef.current.spin = spin; }, [spin]);
  useEffect(() => {
    const api = sceneRef.current; if (!api) return;
    const dimmed = Boolean(focus.ids);
    api.nodes.forEach(({ mat, sm, mesh, glow, n }, id) => {
      const on = !dimmed || focus.ids.has(id);
      const hot = id === selected || id === hover;
      mat.emissiveIntensity = hot ? 1.6 : on ? 0.9 : 0.35;
      mat.opacity = on ? 1 : 0.5;
      sm.opacity = hot ? 1 : on ? 0.7 : 0.1;
      const base = SIZE[n.kind] ?? SIZE.file; mesh.scale.setScalar(hot ? base * 1.5 : base);
      glow.scale.setScalar((GLOW[n.kind] ?? GLOW.file) * (hot ? 1.6 : 1));
    });
    api.edges.forEach((x) => {
      const visible = (x.e.type === 'route' && showRoutes) || (x.e.type === 'link' && showLinks);
      const on = visible && focus.edgeOn(x.e);
      x.on = on;
      x.line.visible = visible;
      x.mat.opacity = on ? (dimmed ? (x.e.type === 'route' ? 0.9 : 0.7) : (x.e.type === 'route' ? 0.4 : 0.2)) : 0.05;
    });
  }, [focus, selected, hover, showRoutes, showLinks]);

  const sel = selected ? nodeById[selected] : null;
  const proj = project ? L.projects.find((p) => p.tag === project) : null;
  const q = query.trim().toLowerCase();
  const results = q.length > 1 ? L.nodes.filter((n) => `${n.label} ${n.purpose}`.toLowerCase().includes(q)).slice(0, 8) : [];
  const counts = { routes: L.edges.filter((e) => e.type === 'route').length, links: L.edges.filter((e) => e.type === 'link').length, locked: L.nodes.filter((n) => n.lock).length };
  const choose = (id) => { setSelected(id); setQuery(''); };
  const resetView = () => { const api = sceneRef.current; if (!api) return; api.camera.position.set(...HOME); api.controls.target.set(0, 0, 0); api.controls.update(); };
  const setLabelRef = (k) => (el) => { if (el) labelRefs.current.set(k, el); else labelRefs.current.delete(k); };
  const pickRegion = (r) => { setSelected(null); setProject(null); setRegion((cur) => (cur === r ? null : r)); };
  const pickProject = (tag) => { setSelected(null); setRegion(null); setProject(tag); };
  const goStep = (i) => {
    const t = TOUR[i]; if (!t) return;
    setStep(i); setQuery('');
    setSelected(t.light.selected ?? null); setProject(t.light.project ?? null); setRegion(t.light.region ?? null);
    setShowRoutes(t.light.routes !== false); setShowLinks(t.light.links !== false);
    if (t.light.reset) resetView();
  };
  const endTour = () => { setStep(null); setSelected(null); setProject(null); setRegion(null); setShowRoutes(true); setShowLinks(true); };
  const tour = step !== null ? TOUR[step] : null;
  const tourCtx = { files: L.nodes.length, routes: counts.routes, links: counts.links, locked: counts.locked, external: L.external.length };

  return (
    <div className="brain" style={{ height: typeof height === 'number' ? `${height}px` : height }}>
      <div className="brain__stage" ref={stageRef}>
        <div className="brain__labels" aria-hidden="true">
          {Object.keys(ANCHORS).map((r) => (
            <button type="button" key={r} ref={setLabelRef(`region:${r}`)} className={`brain__region ${region === r ? 'is-on' : ''} ${focus.ids && !selected && !project && region !== r ? 'is-dim' : ''}`} style={{ '--c': COLORS[r] }} onClick={() => pickRegion(r)}>
              {SHORT[r]} <small>{L.byRegion[r]?.length ?? 0}</small>
            </button>
          ))}
          {labelIds.map((id) => { const n = nodeById[id]; return n ? <span key={id} ref={setLabelRef(id)} className={`brain__tag ${id === selected ? 'is-selected' : ''}`} style={{ '--c': COLORS[n.region] }}>{n.lock && <Icon name="key" size={9} />}{n.label}</span> : null; })}
        </div>
        <div className="brain__tools">
          <div className="seg brain__seg">
            <button type="button" className={`seg__btn ${showRoutes ? 'is-active' : ''}`} onClick={() => setShowRoutes((v) => !v)} title="Read-order routes from AGENTS and the READMEs">Routes {counts.routes}</button>
            <button type="button" className={`seg__btn ${showLinks ? 'is-active' : ''}`} onClick={() => setShowLinks((v) => !v)} title="Cross-links between files">Cross-links {counts.links}</button>
          </div>
          <button type="button" className={`btn btn--sm brain__tool ${spin ? 'is-on' : ''}`} onClick={() => setSpin((v) => !v)}><Icon name="refresh" size={12} /> {spin ? 'Spinning' : 'Still'}</button>
          <button type="button" className="btn btn--sm brain__tool" onClick={resetView}>Reset view</button>
        </div>
        <div className="brain__foot">{L.nodes.length} files · {L.regions.length} regions · {L.edges.length} fibres · {counts.locked} locked · {L.projects.length} projects · drag to turn, scroll to zoom, click a neuron</div>
      </div>

      <aside className="brain__panel">
        <div className="brain__search">
          <Icon name="search" size={14} />
          <input className="brain__input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a file…" aria-label="Find a file" />
          {query && <button type="button" className="brain__x" aria-label="Clear" onClick={() => setQuery('')}><Icon name="x" size={12} /></button>}
        </div>
        {results.length > 0 && (
          <ul className="brain__list brain__results">
            {results.map((n) => <li key={n.id}><button type="button" onClick={() => choose(n.id)}><span className="brain__dot" style={{ '--c': COLORS[n.region] }} /> <strong>{n.label}</strong> <span className="muted">{SHORT[n.region]}</span></button></li>)}
          </ul>
        )}

        {tour ? (
          <div className="brain__card brain__tour">
            <div className="brain__card-head">
              <div>
                <div className="eyebrow">Walkthrough · {step + 1} of {TOUR.length}</div>
                <h3>{tour.title}</h3>
              </div>
              <button type="button" className="btn btn--icon btn--light" aria-label="End walkthrough" onClick={endTour}><Icon name="x" size={14} /></button>
            </div>
            <div className="brain__tour-dots" aria-hidden="true">{TOUR.map((t, i) => <button type="button" key={t.title} className={i === step ? 'is-on' : i < step ? 'is-done' : ''} onClick={() => goStep(i)} title={t.title} />)}</div>
            {tour.body(tourCtx).map((para) => <p key={para.slice(0, 24)} className="brain__intro">{para}</p>)}
            {tour.files && (
              <ul className="brain__list brain__list--files">{tour.files.map((id) => { const n = nodeById[id]; return n ? <li key={id}><button type="button" onClick={() => setSelected(id)}><span className="brain__dot" style={{ '--c': COLORS[n.region] }} /> <strong>{n.label}</strong>{n.lock && <Icon name="key" size={9} />} <span className="muted">{n.purpose}</span></button></li> : null; })}</ul>
            )}
            {tour.regions && (
              <ul className="brain__list brain__list--regions">
                {L.regions.map((r) => <li key={r.id}><button type="button" className={region === r.id ? 'is-on' : ''} onClick={() => setRegion((cur) => (cur === r.id ? null : r.id))}><span className="brain__dot" style={{ '--c': COLORS[r.id] }} /> <strong>{SHORT[r.id]}</strong> <span className="muted">{r.desc}</span><span className="brain__count">{L.byRegion[r.id]?.length ?? 0}</span></button></li>)}
              </ul>
            )}
            {tour.projects && <div className="hstack">{L.projects.map((p) => <button type="button" key={p.tag} className={`chip brain__chipbtn ${project === p.tag ? 'brain__chip--yellow' : ''}`} onClick={() => setProject(p.tag)} title={p.name}>{p.tag} <small>{p.loads.length}</small></button>)}</div>}
            {tour.external && <ul className="brain__list">{L.external.map((x) => <li key={x.name} className="brain__ext-item"><strong>{x.name}</strong><span className="muted">{x.desc}</span></li>)}</ul>}
            {sel && tour.light.selected !== sel.id && <button type="button" className="btn btn--light btn--sm btn--block brain__tour-peek" onClick={endTour}>Leave the walkthrough and open {sel.label}</button>}
            <div className="brain__tour-nav">
              <button type="button" className="btn btn--light btn--sm" onClick={() => goStep(step - 1)} disabled={step === 0}><Icon name="chevronLeft" size={12} /> Back</button>
              {step < TOUR.length - 1
                ? <button type="button" className="btn btn--sm" onClick={() => goStep(step + 1)}>Next <Icon name="chevronRight" size={12} /></button>
                : <button type="button" className="btn btn--sm" onClick={endTour}>Done</button>}
            </div>
          </div>
        ) : sel ? (
          <div className="brain__card">
            <div className="brain__card-head">
              <span className="brain__dot brain__dot--lg" style={{ '--c': COLORS[sel.region] }} />
              <div>
                <h3>{sel.id}</h3>
                <div className="muted brain__card-sub">{SHORT[sel.region]} · {sel.kind === 'root' ? 'control file' : sel.kind === 'readme' ? 'folder guide' : 'file'}{sel.lock ? ' · locked' : ''}</div>
              </div>
              <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={() => setSelected(null)}><Icon name="x" size={14} /></button>
            </div>
            {sel.lock && <div className="brain__lock"><Icon name="key" size={12} /> Locked{sel.lockNote ? `: ${sel.lockNote}` : ': only the founders change this file.'}</div>}
            <dl className="facts brain__facts">
              <dt>What it is</dt><dd>{sel.purpose}</dd>
              <dt>Read it</dt><dd>{sel.read}</dd>
              {sel.sources && <><dt>Sources</dt><dd>{sel.sources}</dd></>}
            </dl>
            <Rel title="Points to" list={(L.outOf[sel.id] ?? []).map((e) => e.t)} onPick={choose} />
            <Rel title="Pointed to by" list={(L.inOf[sel.id] ?? []).map((e) => e.s)} onPick={choose} />
            <div className="brain__rel">
              <div className="eyebrow">Loaded by</div>
              <div className="hstack">
                {L.projects.filter((p) => p.loads.includes(sel.id)).map((p) => <button type="button" key={p.tag} className="chip brain__chipbtn" onClick={() => pickProject(p.tag)}>{p.tag} · {p.name}</button>)}
                {L.projects.every((p) => !p.loads.includes(sel.id)) && <span className="muted" style={{ fontSize: '0.74rem' }}>no project loads it directly</span>}
              </div>
            </div>
            {sel.drive && <a className="btn btn--block brain__open" href={`https://drive.google.com/open?id=${sel.drive}`} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={13} /> Open in Drive</a>}
          </div>
        ) : proj ? (
          <div className="brain__card">
            <div className="brain__card-head">
              <span className="chip brain__chip--yellow">{proj.tag}</span>
              <div><h3>{proj.name}</h3><div className="muted brain__card-sub">{proj.ws}</div></div>
              <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={() => setProject(null)}><Icon name="x" size={14} /></button>
            </div>
            <div className="eyebrow" style={{ marginBottom: 4 }}>Loads {proj.loads.length} files</div>
            <ul className="brain__list">{proj.loads.map((id) => { const n = nodeById[id]; return <li key={id}><button type="button" onClick={() => choose(id)}><span className="brain__dot" style={{ '--c': COLORS[n?.region] }} /> {n?.label ?? id}{n?.lock && <Icon name="key" size={9} />}</button></li>; })}</ul>
          </div>
        ) : (
          <div className="brain__card">
            <h3>Nirvana Stays Business Brain</h3>
            <button type="button" className="btn btn--sm btn--block brain__tour-start" onClick={() => goStep(0)}><Icon name="sparkle" size={13} /> Walk me through how it works</button>
            <p className="muted brain__intro">Every file in 01_BUSINESS BRAIN and how they link. The control files sit in the middle and route every session to its folder; a fibre takes the colour of the folder it leads to. {region ? <>Showing <strong style={{ color: COLORS[region] }}>{SHORT[region]}</strong>.</> : 'Click a region label on the brain to light up one lobe.'}</p>
            <div className="brain__stats">
              <div><strong>{L.nodes.length}</strong><small>files</small></div>
              <div><strong>{counts.routes}</strong><small>routes</small></div>
              <div><strong>{counts.links}</strong><small>cross-links</small></div>
              <div><strong>{counts.locked}</strong><small>locked</small></div>
            </div>
            <div className="eyebrow" style={{ margin: '0.8rem 0 0.3rem' }}>Regions</div>
            <ul className="brain__list brain__list--regions">
              {L.regions.map((r) => (
                <li key={r.id}><button type="button" className={region === r.id ? 'is-on' : ''} onClick={() => pickRegion(r.id)}><span className="brain__dot" style={{ '--c': COLORS[r.id] }} /> <strong>{SHORT[r.id]}</strong> <span className="muted">{r.desc}</span><span className="brain__count">{L.byRegion[r.id]?.length ?? 0}</span></button></li>
              ))}
            </ul>
            <div className="eyebrow" style={{ margin: '0.8rem 0 0.3rem' }}>Projects · what each AI workspace loads</div>
            <div className="hstack">{L.projects.map((p) => <button type="button" key={p.tag} className="chip brain__chipbtn" onClick={() => pickProject(p.tag)} title={p.name}>{p.tag} <small>{p.loads.length}</small></button>)}</div>
            <details className="brain__ext">
              <summary className="eyebrow">Outside the brain · {L.external.length} Drive folders</summary>
              <ul className="brain__list">{L.external.map((x) => <li key={x.name} className="brain__ext-item"><strong>{x.name}</strong><span className="muted">{x.desc}</span></li>)}</ul>
            </details>
          </div>
        )}
      </aside>
    </div>
  );
}

function Rel({ title, list, onPick }) {
  if (!list.length) return null;
  return (
    <div className="brain__rel">
      <div className="eyebrow">{title} · {list.length}</div>
      <ul className="brain__list">{list.map((id) => { const n = nodeById[id]; return <li key={id}><button type="button" onClick={() => onPick(id)}><span className="brain__dot" style={{ '--c': COLORS[n?.region] }} /> {n?.label ?? id} <span className="muted">{SHORT[n?.region]}</span></button></li>; })}</ul>
    </div>
  );
}
