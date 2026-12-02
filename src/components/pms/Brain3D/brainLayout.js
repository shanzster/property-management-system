/**
 * Where each region of the Business Brain sits inside the 3D brain, and the
 * colours the brain map uses. Positions are in brain units: x runs left to
 * right (±1.1), y bottom to top (±0.9), z back to front (±1.1).
 *
 * The placement is anatomical on purpose, so it reads like a brain: the root
 * control files sit at the thalamus in the middle, marketing and company in
 * the left frontal lobe, growth in the right frontal lobe, brand on top,
 * properties in the right parietal lobe, guest experience and finance at the
 * back where things are seen and checked, team and operations in the left
 * temporal and occipital lobes, and the archive in the cerebellum.
 */
import BRAIN from '../../../data/brain.json';

export const COLORS = {
  root: '#7aa2ff', '01_company': '#a796ff', '02_brand': '#f07fae', '03_properties': '#4fd1a8', '04_marketing': '#f2a25a',
  '05_guest-experience': '#e6c14e', '06_operations': '#6fb4e0', '07_team': '#c39be0', '08_finance-and-legal': '#8cc463', '09_growth': '#f17c6f', '99_archive': '#9aa5b2',
};

export const ANCHORS = {
  root: [0, 0.0, 0.1],
  '01_company': [-0.55, 0.5, 0.6],
  '04_marketing': [-0.85, 0.0, 0.5],
  '02_brand': [0.0, 0.85, 0.0],
  '09_growth': [0.6, 0.5, 0.65],
  '03_properties': [0.9, 0.15, -0.15],
  '05_guest-experience': [0.6, -0.1, -0.8],
  '08_finance-and-legal': [0.0, 0.3, -1.0],
  '07_team': [-0.6, -0.15, -0.75],
  '06_operations': [-0.9, -0.3, -0.05],
  '99_archive': [0.0, -0.8, -0.65],
};

export const SHORT = {
  root: 'Root', '01_company': 'Company', '02_brand': 'Brand', '03_properties': 'Properties', '04_marketing': 'Marketing',
  '05_guest-experience': 'Guest experience', '06_operations': 'Operations', '07_team': 'Team', '08_finance-and-legal': 'Finance & legal', '09_growth': 'Growth', '99_archive': 'Archive',
};

const RADIUS = { default: 0.3, root: 0.22 };

function fib(n, r, i) {
  const y = 1 - ((2 * i + 1) / n);
  const rr = Math.sqrt(Math.max(0, 1 - y * y));
  const th = i * 2.399963;
  return [rr * Math.cos(th) * r, y * r * 0.8, rr * Math.sin(th) * r];
}

/** Returns { nodes, edges, positions: Map id -> [x,y,z], byRegion, inOf, outOf, projects, regions, external } */
export function layoutBrain(data = BRAIN) {
  const positions = new Map();
  const byRegion = {};
  data.nodes.forEach((n) => { (byRegion[n.region] ??= []).push(n); });
  Object.entries(byRegion).forEach(([region, list]) => {
    const [cx, cy, cz] = ANCHORS[region] ?? [0, 0, 0];
    if (region === 'root') {
      // the five control files in a ring, AGENTS.md in the middle
      const ring = list.filter((n) => n.id !== 'AGENTS.md');
      positions.set('AGENTS.md', [cx, cy + 0.02, cz]);
      ring.forEach((n, i) => { const a = (i / ring.length) * Math.PI * 2; positions.set(n.id, [cx + Math.cos(a) * RADIUS.root, cy - 0.06 + Math.sin(a * 2) * 0.04, cz + Math.sin(a) * RADIUS.root]); });
      return;
    }
    const readme = list.find((n) => n.kind === 'readme');
    const files = list.filter((n) => n.kind !== 'readme');
    if (readme) positions.set(readme.id, [cx, cy + 0.02, cz]);
    files.forEach((n, i) => { const [dx, dy, dz] = fib(files.length, RADIUS.default, i); positions.set(n.id, [cx + dx, cy + dy, cz + dz]); });
  });
  const inOf = {}; const outOf = {};
  data.edges.forEach((e) => { (outOf[e.s] ??= []).push(e); (inOf[e.t] ??= []).push(e); });
  return { nodes: data.nodes, edges: data.edges, positions, byRegion, inOf, outOf, projects: data.projects, regions: data.regions, external: data.external, brainFolder: data.brainFolder };
}

export const nodeById = Object.fromEntries(BRAIN.nodes.map((n) => [n.id, n]));
