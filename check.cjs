const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(process.argv[2] || __dirname);
const homepage = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const desktop = fs.readFileSync(path.join(root, 'retro-desktop.html'), 'utf8');
const tutoring = fs.readFileSync(path.join(root, 'tutoring.html'), 'utf8');
const simulationLicense = fs.readFileSync(path.join(root, 'simulations', 'LICENSE.md'), 'utf8');
const links = [...homepage.matchAll(/href="([^"]+)"/g)].map(match => match[1]);
const launches = links.filter(link => link.startsWith('simulations/'));
assert.equal(launches.length, 15);
assert.equal((homepage.match(/<style\b/g) || []).length, 1);
for (const html of [homepage, desktop]) {
  for (const [, attributes, contents] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/type="importmap"/.test(attributes)) JSON.parse(contents);
    else new vm.Script(contents);
  }
  assert(html.includes('@view-transition{navigation:auto}'), 'Preserve page transitions');
}
assert.equal((homepage.match(/<a class="tile"/g) || []).length, 17);
assert.equal((homepage.match(/data-icon="[a-z]+">/g) || []).length, 22);
assert(homepage.includes('Initials.mount()') && !homepage.includes('src="initials.js"'), 'Homepage initials must ship inline');
for (const id of ['about', 'research', 'teaching', 'for-fun', 'arrival', 'typed-description']) {
  assert(homepage.includes(`id="${id}"`), `Missing homepage section: ${id}`);
}
assert(homepage.includes('<h1>Duy Pham</h1>'), 'Homepage name must be immediately readable');
assert(!/mascot|·|&middot;|&#(?:183|x0*b7);/i.test(homepage), 'Homepage must omit mascots and middle-dot separators');
assert(homepage.includes('href="retro-desktop"'), 'Homepage must link to the desktop');
assert(!homepage.includes('Compare the first version'), 'Do not publish mockup comparison links');
assert(desktop.includes('id="homepage-project" href="./"'), 'Desktop must link back to the homepage');
assert(desktop.includes('id="boot-screen"'), 'Preserve the desktop boot sequence');
assert(homepage.includes('href="tutoring"'), 'Homepage must link to tutoring');
assert(!tutoring.includes('data-placeholder'), 'Fill in the tutoring placeholders before publishing');
assert(simulationLicense.includes('creativecommons.org/licenses/by-nc-sa/4.0/'), 'Missing shared simulation license');
const jokes = desktop.match(/const trashJokes = (\[[^\n]+\]);/);
assert(jokes, 'Preserve the original trash jokes');
assert.equal(vm.runInNewContext(jokes[1]).length, 6);
// Every link on every published page leads to a file, resolved the way GitHub Pages does it: folder/ serves
// folder/index.html and page serves page.html. Letter case must match, and a #fragment must name an id there.
// Links are written short (simulations/buffer/, tutoring), never ending in index.html or .html.
const exactly = target => {
  let directory = root;
  for (const part of path.relative(root, target).split(path.sep).filter(Boolean)) {
    if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory() || !fs.readdirSync(directory).includes(part)) return false;
    directory = path.join(directory, part);
  }
  return true;
};
const servedFile = target => [target, target + '.html', path.join(target, 'index.html')]
  .find(file => exactly(file) && fs.statSync(file).isFile());
const publishedPages = fs.readdirSync(root, { recursive: true }).map(name => name.split(path.sep).join('/'))
  .filter(name => name.endsWith('.html') && !/^(\.git|node_modules|output|_site)\//.test(name) && !name.includes('/vendor/'));
assert(publishedPages.includes('simulations/index.html') && publishedPages.includes('404.html'), 'Missing simulations list or 404 page');
for (const page of publishedPages) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(data:|https?:|mailto:|\$\{)/.test(href) || href.startsWith('#/')) continue;
    const [target, fragment] = href.split('#').map((part, i) => i ? part : part.split('?')[0]);   // a ?query is not part of the path
    assert(!/(^|\/)index\.html$|[^/]\.html$/.test(target), `${page}: write ${href} without index.html or .html`);
    const base = target.startsWith('/') ? root : path.join(root, path.dirname(page));
    const file = target ? servedFile(path.join(base, target)) : path.join(root, page);
    assert(file, `${page}: broken link ${href}`);
    if (fragment && file.endsWith('.html')) assert(fs.readFileSync(file, 'utf8').includes(`id="${fragment}"`), `${page}: missing anchor ${href}`);
  }
}

function loadModel(slug, id, exportName) {
  const html = fs.readFileSync(path.join(root, 'simulations', slug, 'index.html'), 'utf8');
  const script = html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`));
  assert(script, `Missing model: ${slug}`);
  const context = { window: {} };
  vm.runInNewContext(script[1], context);
  return context.window[exportName];
}
const atom = loadModel('build-an-atom', 'build-atom-model', 'buildAtomModel');
let state = atom.createState();
state = atom.reduce(state, { type: 'preset', preset: 'carbon-14' });
assert.equal(atom.getSnapshot(state).isotopeName, 'Carbon-14');
assert.equal(atom.getSnapshot(state).stability, 'unstable');
assert.equal(atom.getSnapshot(state).lewisDots, 4);
assert.equal(atom.getSnapshot({ protons: 3, neutrons: 4, electrons: 2 }).lewisDots, 0);
assert.equal(atom.getSnapshot({ protons: 8, neutrons: 8, electrons: 10 }).lewisDots, 8);
state = atom.reduce(state, { type: 'remove', particle: 'electrons' });
assert.equal(atom.getSnapshot(state).charge, 1);
state = atom.reduce(state, { type: 'undo' });
assert.equal(atom.getSnapshot(state).charge, 0);
state = atom.reduce(state, { type: 'reset' });
assert.equal(atom.getSnapshot(state).element, null);

const electrons = loadModel('electron-configuration', 'electron-config-model', 'electronConfigModel');
assert.equal(Object.keys(electrons.ELEMENTS).length, 20);
for (const [symbol, element] of Object.entries(electrons.ELEMENTS)) {
  const complete = electrons.getSnapshot(symbol, element.atomicNumber);
  assert.equal(complete.electronCount, element.atomicNumber, symbol);
  assert.equal(complete.notation, element.notation, symbol);
  assert.equal(complete.complete, true, symbol);
  assert.equal(electrons.getSnapshot(symbol, 0).electronCount, 0, symbol);
}
assert.equal(electrons.getSnapshot('Ca', 20).notation, '1s² 2s² 2p⁶ 3s² 3p⁶ 4s²');

// Mirror-image molecules: R and S from the coordinates match the labels RDKit read back from each drawing, a wedge is always a bond
// toward the viewer, and the half turn leaves only an achiral molecule fully matched.
const chirality = loadModel('chirality', 'chirality-model', 'chiralityModel');
const rdkit = { butanol: 'R', chfclbr: 'R', lactic: 'R', alanine: 'R', carvone: 'S', propanol: null, meso: null };
assert.deepEqual(chirality.MOLS.map(mol => mol.key).join(), Object.keys(rdkit).join());
for (const mol of chirality.MOLS) {
  assert.equal(mol.draw.length, 3, mol.key);
  // Joints: every bond touches its atoms or stops short of a letter, and no wedge, hash or line runs past the atom it starts from.
  for (const drawing of mol.draw) for (const [, bond, stereo, path] of drawing.body.matchAll(/class='bond-(\d+)( wedge| hash)?' d='([^']+)'/g)) {
    const [a, b] = (stereo ? [mol.bonds[bond][0] === mol.stereo.find(s => s[0] === +bond)[1] ? 1 : 0].flatMap(start => [mol.bonds[bond][start], mol.bonds[bond][1 - start]]) : mol.bonds[bond]).map(i => drawing.pts[i]), length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const [x, y] of [...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(p => p.slice(1).map(Number))) {
      const along = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / length;
      assert(along > (stereo ? -.01 : -.8) && along < length + 1, `${mol.key}: bond ${bond} sticks out`);
    }
  }
  for (const [bond, atom, way] of mol.stereo) {
    const start = mol.bonds[bond].slice(0, 2).find(end => end !== atom);
    assert((mol.atoms[atom][3] - mol.atoms[start][3]) * way > .2, `${mol.key}: atom ${atom} is on the side its wedge or hash shows`);
    assert(mol.draw.every(drawing => drawing.body.includes(`bond-${bond} ${way > 0 ? 'wedge' : 'hash'}'`) || drawing !== mol.draw[0]), `${mol.key}: bond ${bond} is drawn`);
  }
  const missed = mol.atoms.filter((atom, i) => !mol.atoms.some(other => other[0] === atom[0] && Math.hypot(...chirality.laid(mol, i).map((v, k) => v - other[k + 1])) < .05)).length;
  assert.equal(missed === 0, !rdkit[mol.key], `${mol.key}: ${missed} atoms miss`);
  if (!rdkit[mol.key]) continue;
  const other = rdkit[mol.key] === 'R' ? 'S' : 'R';
  assert.deepEqual([mol.label, chirality.hand(mol), chirality.hand(mol, true)].join(), [rdkit[mol.key], rdkit[mol.key], other].join(), mol.key);
  assert(mol.names[0].startsWith(`(${mol.label})-`) && mol.names[1].startsWith(`(${other})-`), mol.key);
  assert.equal(mol.groups.length, 4, mol.key);
}

// Atomic orbitals against textbook results: n − 1 nodes in all, a mean distance of (3n² − l(l + 1)) / 2 Bohr radii, known radial nodes,
// and dots that follow the same distribution as the graph.
const orbitals = loadModel('orbitals', 'orbital-model', 'orbitalModel');
for (let n = 1; n <= 4; n++) for (let l = 0; l < n; l++) for (let m = 0; m < 2 * l + 1; m++) {
  const o = orbitals.orbital(n, l, m), name = o.shell + o.sub, dots = orbitals.sample(o, 20000), mean = (3 * n * n - l * (l + 1)) / 2, far = 2 * n * n + 9 * n;
  assert.equal(o.radial.length + o.planes + o.cones, n - 1, `${name} nodes`);
  assert(Math.abs(o.within(far) - 1) < 1e-3, `${name} is normalized`);
  let sum = 0; for (let i = 0; i < 4000; i++) { const r = (i + .5) * far / 4000; sum += r * o.P(r) * far / 4000; }
  assert(Math.abs(sum / mean - 1) < 1e-3, `${name} mean distance`);
  let dotMean = 0, dense = 0; const edge = orbitals.level(dots) ** 2;
  for (let i = 0; i < 20000; i++) { dotMean += Math.hypot(...dots.at.slice(3 * i, 3 * i + 3)) / 20000; if (dots.dens[i] >= edge) dense++; }
  assert(Math.abs(dotMean / mean - 1) < .02, `${name} dots`);
  assert(Math.abs(dense / 20000 - .9) < .001, `${name} surface holds 90%`);
  let whole = 0; for (let i = 0; i < 60; i++) for (let j = 0; j < 24; j++) { const z = -1 + (i + .5) / 30, a = (j + .5) * Math.PI / 12, q = Math.sqrt(1 - z * z); whole += (o.K * o.ang(q * Math.cos(a), q * Math.sin(a), z)) ** 2 * Math.PI / 360; }
  assert(Math.abs(whole - 1) < .01, `${name} angular part is normalized`);
}
for (const [n, l, nodes] of [[2, 0, [2]], [3, 0, [(9 - 3 * Math.sqrt(3)) / 2, (9 + 3 * Math.sqrt(3)) / 2]], [3, 1, [6]], [4, 2, [12]]]) orbitals.orbital(n, l).radial.forEach((r, i) => assert(Math.abs(r - nodes[i]) < 1e-6, `${n},${l} node`));
assert(Math.abs(orbitals.orbital(1, 0).radius(.9) * orbitals.A0 - 140.8) < .5, '1s holds 90% within 141 pm');

const gasHtml = fs.readFileSync(path.join(root, 'simulations/ideal-gas-law/index.html'), 'utf8');
for (const slug of ['ideal-gas-law', 'electron-configuration', 'build-an-atom', 'molecular-shape-polarity', 'bond-models', 'le-chatelier', 'titration', 'acid-base-strength', 'buffer', 'nuclear-decay', 'energy-diagram', 'organic-mechanisms', 'iupac-naming', 'chirality', 'orbitals']) {
  const html = fs.readFileSync(path.join(root, 'simulations', slug, 'index.html'), 'utf8');
  assert(!/folsom|losrios|chem[ _-]*305/i.test(html), `${slug} has institutional branding`);
  assert(html.includes('creativecommons.org/licenses/by-nc-sa/4.0/'), `${slug} must use the shared simulation license`);
  assert(html.includes('<nav class="crumbs" aria-label="Breadcrumb"><a href="../../#teaching">Home</a><span aria-hidden="true">/</span><a href="../">Simulations</a>'), `${slug} must have the breadcrumb`);
  assert(fs.readFileSync(path.join(root, 'simulations/index.html'), 'utf8').includes(`href="${slug}/"`), `${slug} must be on the simulations list`);
  // Opt in only without reduced motion, as the homepage does; otherwise returning home aborts the transition.
  const optIns = html.match(/@view-transition\s*\{/g) || [];
  const motionOnly = html.match(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{\s*@view-transition\s*\{\s*navigation:\s*auto\s*\}/g) || [];
  assert(optIns.length && optIns.length === motionOnly.length, `${slug} must opt in to page transitions only without reduced motion`);
}
const gasScript = gasHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
const modelStart = gasScript.indexOf('const R =');
const modelEnd = gasScript.indexOf('function updateControls');
assert(modelStart >= 0 && modelEnd > modelStart, 'Gas model boundaries must exist');
const gas = vm.createContext({ document: { getElementById: () => ({ step: '1' }) } });
vm.runInContext(gasScript.slice(modelStart, modelEnd), gas);
for (const [mode, variable, value] of [['boyle', 'V', 10], ['charles', 'T', 450], ['gaylussac', 'T', 450], ['avogadro', 'n', 2], ['ideal', 'V', 30]]) {
  const result = vm.runInContext(`resetState('${mode}'); state.${variable} = ${value}; reconcile('${variable}'); ({...state})`, gas);
  assert(Math.abs(result.P * result.V - result.n * 0.0821 * result.T) < 1e-9, mode);
  if (mode === 'charles' || mode === 'avogadro') assert.equal(result.P, 1, mode);
  if (mode === 'gaylussac') assert.equal(result.V, 20, mode);
}
const molecularHtml = fs.readFileSync(path.join(root, 'simulations/molecular-shape-polarity/index.html'), 'utf8');
const imports = JSON.parse(molecularHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
assert.equal(Object.keys(imports).length, 5);
assert(Object.values(imports).every(url => url.startsWith('data:text/javascript;base64,')), 'Molecular modules must be bundled');
assert(molecularHtml.includes('Permission is hereby granted'), 'Preserve the Three.js MIT license');
const molecularCode = Buffer.from(imports['molecule-model'].split(',')[1], 'base64').toString('utf8');
const molecular = vm.runInNewContext(molecularCode.replace(/^export /gm, '') + '\n({molecules, netDipole})');
assert.equal(Object.keys(molecular.molecules).length, 15);
const polar = ['sulfur', 'ammonia', 'water', 'seesaw', 'tshape', 'squarePyramid', 'tshape6'];
for (const [key, model] of Object.entries(molecular.molecules)) {
  assert.equal(model.positions.length + model.lonePairs.length, model.electronDomains, key);
  assert.equal(Math.hypot(...molecular.netDipole(model)) > 1e-8, polar.includes(key), key);
}
const bondHtml = fs.readFileSync(path.join(root, 'simulations/bond-models/index.html'), 'utf8');
const bondScripts = [...bondHtml.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(match => match[1]);
for (const script of bondScripts) new vm.Script(script);
const bonds = vm.runInNewContext(bondScripts[0] + '; ({ examples, tally })');
const bondExpected = {
  h2: [2, 2, [2, 2], [0, 0]], cl2: [14, 2, [8, 8], [0, 0]],
  o2: [12, 4, [8, 8], [0, 0]], n2: [10, 6, [8, 8], [0, 0]],
  nacl: [8, 0, [0, 8], [1, -1]], mgo: [8, 0, [0, 8], [2, -2]],
  cacl2: [16, 0, [0, 8, 8], [2, -1, -1]],
};
assert.deepEqual(Array.from(bonds.examples, example => example.id).sort(), Object.keys(bondExpected).sort());
for (const example of bonds.examples) {
  const before = bonds.tally(example, false), after = bonds.tally(example, true);
  assert.deepEqual(JSON.parse(JSON.stringify([after.total, after.shared, after.counts, after.charges])), bondExpected[example.id], example.id);
  assert.equal(before.total, after.total, example.id + ': electrons conserved');
}
assert.equal((bondHtml.match(/<style>/g) || []).length, 1);
assert(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(bondHtml), 'Bond models must remain standalone');
const equilibrium = loadModel('le-chatelier', 'equilibrium-model', 'Equilibrium');
for (const key of ['no2', 'hi', 'haber']) {
  const start = equilibrium.create(key);
  assert(Math.abs(Math.log(equilibrium.Q(start) / equilibrium.K(start))) < 1e-9, key);
}
// Heating favours the endothermic direction: K rises for N₂O₄ ⇌ 2 NO₂ and falls for the Haber process.
assert(equilibrium.Kc(equilibrium.reactions.no2, 373.15) > equilibrium.Kc(equilibrium.reactions.no2, 298.15));
assert(equilibrium.Kc(equilibrium.reactions.haber, 873.15) < equilibrium.Kc(equilibrium.reactions.haber, 773.15));
assert(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(fs.readFileSync(path.join(root, 'simulations/le-chatelier/index.html'), 'utf8')), 'Le Chatelier must remain standalone');
// Titration: its images ship beside the page, and the endpoint is the first lasting pink at 25.05 mL.
const titrationHtml = fs.readFileSync(path.join(root, 'simulations/titration/index.html'), 'utf8');
const titrationImages = [...titrationHtml.matchAll(/(?:href|src)="((?:realistic\/)?[\w-]+\.webp)"/g)].map(match => match[1]);
assert.equal(new Set(titrationImages).size, 7, 'Titration images');
for (const image of titrationImages) {
  let directory = path.join(root, 'simulations', 'titration');
  for (const part of image.split('/')) {
    assert(fs.readdirSync(directory).includes(part), `Missing or incorrectly cased titration image: ${image}`);
    directory = path.join(directory, part);
  }
}
const titration = vm.createContext({});
for (const id of ['chemistry', 'indicators']) vm.runInContext(titrationHtml.match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`))[1], titration);
const titrationAt = volume => vm.runInContext(`(() => { const { pH } = solutionAt(${volume}, 'hcl'); return { pH, state: indicators.phenolphthalein.appearance(pH, ${volume}).state }; })()`, titration);
assert(Math.abs(titrationAt(25.05).pH - 9.9995663577) < 1e-6 && titrationAt(25.05).state === 'faint pink', 'Titration endpoint');
assert.equal(titrationAt(25).state, 'colorless', 'Titration equivalence stays colorless');
// Acid and base strength: at 0.10 M a strong solute ionizes completely and a weak one rests at 1 of 75.
const acids = loadModel('acid-base-strength', 'acid-base-model', 'AcidBase');
for (const [key, intact, ion, left] of [['strongAcid', 'HCl', 'hydronium', 0], ['weakAcid', 'acetic', 'hydronium', 74], ['strongBase', null, 'hydroxide', 0], ['weakBase', 'ammonia', 'hydroxide', 74]]) {
  const sim = acids.create(key);
  acids.add(sim);
  for (let step = 0; step < 60 * 240; step++) acids.step(sim, 1 / 60);
  assert.equal(intact ? acids.count(sim, intact) : acids.solid(sim), left, key);
  assert.equal(acids.count(sim, ion), 75 - left, key);
}
assert(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(fs.readFileSync(path.join(root, 'simulations/acid-base-strength/index.html'), 'utf8')), 'Acid and base strength must remain standalone');
assert(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(fs.readFileSync(path.join(root, 'simulations/buffer/index.html'), 'utf8')), 'Buffers must remain standalone');
// Nuclear decay: every step conserves mass number and atomic number and changes them as its mode says, every
// chain ends at a stable nuclide (or where the data deliberately stops), and uranium-238 reaches lead-206 by the
// textbook 8 alpha and 6 beta decays. A seeded sample of 10,000 nuclei lands within 3σ of half after one half-life.
const nuclear = loadModel('nuclear-decay', 'nuclear-model', 'nuclearModel');
const shifts = { alpha: [-2, -4], 'beta-': [1, 0], 'beta+': [-1, 0], ec: [-1, 0], gamma: [0, 0] };
for (const [key, nuclide] of Object.entries(nuclear.NUCLIDES)) {
  assert(nuclear.ELEMENTS[nuclide.Z], `${key}: element`);
  assert.equal(key.replace(/m$|\*$/, ''), `${nuclear.ELEMENTS[nuclide.Z][0]}-${nuclide.A}`, `${key}: key matches Z and A`);
  if (nuclide.stable || nuclide.more) continue;
  const step = nuclear.decay(key), [dZ, dA] = shifts[nuclide.mode];
  assert(nuclear.NUCLIDES[nuclide.to], `${key}: daughter ${nuclide.to} is listed`);
  assert.equal(step.A[0], step.A[1], `${key}: mass number conserved`);
  assert.equal(step.Z[0], step.Z[1], `${key}: atomic number conserved`);
  assert.deepEqual([step.daughter.Z - nuclide.Z, step.daughter.A - nuclide.A], [dZ, dA], `${key}: ${nuclide.mode} shift`);
  assert(nuclide.mode === 'gamma' ? nuclide.state : step.daughter.key !== key, `${key}: only an excited nucleus emits gamma`);
}
// The band of stability agrees with the nuclide table: 251 stable nuclides, every endpoint among them, no decaying nuclide.
assert.equal(Object.values(nuclear.STABLE_NUCLIDES).flat().length, 251);
for (const [key, nuclide] of Object.entries(nuclear.NUCLIDES)) {
  const listed = (nuclear.STABLE_NUCLIDES[nuclide.Z] || []).includes(nuclide.A) && !nuclide.state;
  assert.equal(listed, !!nuclide.stable, `${key}: stability matches the stable-nuclide list`);
}
for (const [, keys] of nuclear.STARTS) for (const key of keys) {
  const steps = nuclear.chain(key), end = nuclear.NUCLIDES[steps[steps.length - 1].daughter.key];
  assert(end.stable || end.more, `${key}: chain ends`);
}
const uranium = nuclear.chain('U-238'), modeCount = mode => uranium.filter(step => step.mode === mode).length;
assert.equal(uranium[uranium.length - 1].daughter.key, 'Pb-206');
assert.deepEqual([uranium.length, modeCount('alpha'), modeCount('beta-')], [14, 8, 6], 'U-238 series');
for (const [key, product] of Object.entries(nuclear.HALF_LIFE)) assert(nuclear.NUCLIDES[key].half && nuclear.NUCLIDES[product], key);
const decayTimes = nuclear.sample(10000, 12345), half = nuclear.remaining(decayTimes, 1);
assert(Math.abs(half - 5000) < 150, `Half-life sample: ${half} of 10000 left after one half-life`);
assert(Math.abs(nuclear.remaining(decayTimes, 3) - 1250) < 3 * Math.sqrt(10000 * .125 * .875), 'Three half-lives leave an eighth');
assert.equal(nuclear.fraction(2), .25);
assert(Math.abs(nuclear.halfLivesFor(.25) - 2) < 1e-12);
assert(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(fs.readFileSync(path.join(root, 'simulations/nuclear-decay/index.html'), 'utf8')), 'Nuclear decay must remain standalone');
// Energy diagrams: for any shape the page allows, Ea,fwd − Ea,rev = ΔH (summed over steps), peaks sit above their
// neighbours, and a catalyst lowers both barriers alike so ΔH stays put.
const energy = loadModel('energy-diagram', 'energy-model', 'energyModel');
// A small seeded generator (mulberry32) so the random shapes are the same on every run.
const energyRandom = (a => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
})(2024);
for (let i = 0; i < 3000; i++) {
  const two = i % 2 === 1, keys = two ? ['R', 'TS1', 'I', 'TS2', 'P'] : ['R', 'TS', 'P'];
  const raw = { steps: two ? 2 : 1 };
  for (const key of keys) raw[key] = energyRandom() * 320 - 10;
  const lv = energy.normalize(raw, keys[i % keys.length]), b = energy.barriers(lv), cb = energy.barriers(energy.catalyzed(lv));
  for (const key of keys) assert(lv[key] >= 0 && lv[key] <= energy.EMAX && lv[key] % 5 === 0, `energy level ${key}`);
  assert.equal(b.steps.reduce((sum, s) => sum + s.eaF - s.eaR, 0), b.dH, 'Ea,fwd − Ea,rev = ΔH');
  for (const [s, c] of b.steps.map((s, j) => [s, cb.steps[j]])) {
    assert(s.eaF >= 10 && s.eaR >= 10 && c.eaF > 0 && c.eaR > 0 && c.eaF <= s.eaF, 'Barriers stay positive');
    assert.equal(s.eaF - c.eaF, s.eaR - c.eaR, 'A catalyst lowers both directions alike');
  }
  if (two) assert(lv.I > Math.max(lv.R, lv.P) && b.slow === (lv.TS2 > lv.TS1 ? 1 : 0), 'Two-step shape');
  assert.equal(cb.dH, b.dH, 'A catalyst leaves ΔH alone');
}
// Each reaction's molecule frames: one keyframe per minimum and peak, whole-number bond orders at the minima,
// half-made bonds at every transition state, and the preset diagrams already within the page's limits.
for (const [key, rx] of Object.entries(energy.REACTIONS)) {
  assert.equal(rx.keys.length, 2 * rx.steps + 1, `${key}: keyframes`);
  assert.equal(energy.PRESETS[key].steps, rx.steps, `${key}: preset steps`);
  assert.deepEqual(energy.normalize(energy.PRESETS[key], null), energy.PRESETS[key], `${key}: preset is valid`);
  for (const a of rx.atoms) assert.equal(a.at.length, rx.keys.length, `${key}: atom frames`);
  rx.keys.forEach((xi, n) => {
    const orders = energy.frameAt(rx, xi).orders.map(o => o.o);
    if (n % 2 === 0) orders.forEach(o => assert(Math.abs(o - Math.round(o)) < 1e-9, `${key}: whole bonds at a minimum`));
    else assert(orders.some(o => Math.abs(o - Math.round(o)) > .4), `${key}: partial bonds at a transition state`);
  });
}
assert.equal(energy.barriers(energy.PRESETS.da).steps[0].eaF, 115, 'Diels–Alder Ea ≈ 115 kJ/mol (27.5 kcal/mol)');
// 2 H2 + O2 -> 2 H2O(g): dH = 2 x (-241.8) = -483.6 kJ, drawn on the 5 kJ grid with a taller energy axis.
assert.equal(energy.barriers(energy.PRESETS.h2o).dH, -485, 'H2 + O2: dH is about -484 kJ');
for (let i = 0; i < 500; i++) {
  const lv = energy.normalize({ steps: 1, max: 600, R: energyRandom() * 640 - 20, TS: energyRandom() * 640 - 20, P: energyRandom() * 640 - 20 }, ['R', 'TS', 'P'][i % 3]);
  assert(lv.max === 600 && lv.R >= 0 && lv.P >= 0 && lv.TS <= 600 && lv.TS >= Math.max(lv.R, lv.P) + 10, 'Taller axis keeps its limits');
}
assert(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(fs.readFileSync(path.join(root, 'simulations/energy-diagram/index.html'), 'utf8')), 'Energy diagrams must remain standalone');
// IUPAC naming: the engine gives the 2013 preferred name for reference structures, including the rules that
// differ from older textbooks, and every tier generates named, drawable, plausible questions whose
// wrong options are never accepted names. (Names were also round-tripped through OPSIN and RDKit offline.)
const iupac = loadModel('iupac-naming', 'iupac-model', 'IupacModel');
const iupacGold = {
  'CC(C)C': '2-methylpropane', 'CCC(CC)CC': '3-ethylpentane', 'CCC(C)(CC)C(C)CC': '3-ethyl-3,4-dimethylhexane',
  'CC(C)CC(CC)CC(C)C': '4-ethyl-2,6-dimethylheptane', 'CCCC(C(C)C)CCC': '4-(propan-2-yl)heptane',
  'CC(Br)CC(C)Cl': '2-bromo-4-chloropentane', 'CC(C)(C)CCl': '1-chloro-2,2-dimethylpropane', 'CCCl': 'chloroethane',
  'FC(F)(F)C(Cl)Br': '2-bromo-2-chloro-1,1,1-trifluoroethane', 'CC1CCCCC1': 'methylcyclohexane',
  'CCC1CCC(C)C1': '1-ethyl-3-methylcyclopentane', 'CCCCCC1CC1': 'pentylcyclopropane', 'C=CC': 'propene',
  'C=CCC': 'but-1-ene', 'C=CC=C': 'buta-1,3-diene', 'CC1CCCC=C1': '3-methylcyclohex-1-ene', 'C1=CCCCC1': 'cyclohexene',
  'C#CCC=C': 'pent-1-en-4-yne', 'CC=CC#C': 'pent-3-en-1-yne', 'CC(C)O': 'propan-2-ol', 'CC(O)CO': 'propane-1,2-diol',
  'OC1CCCCC1': 'cyclohexanol', 'CC1CCCCC1O': '2-methylcyclohexan-1-ol', 'ClCCO': '2-chloroethan-1-ol',
  'OC1C=CCCC1': 'cyclohex-2-en-1-ol', 'OCCC1CCCCC1': '2-cyclohexylethan-1-ol', 'CC=O': 'acetaldehyde',
  'CC(C)C=O': '2-methylpropanal', 'CC(C)=O': 'propan-2-one', 'CC(=O)CC(C)=O': 'pentane-2,4-dione', 'CC(O)=O': 'acetic acid',
  'OC(=O)CC(O)=O': 'propanedioic acid', 'CC(=O)CC(O)=O': '3-oxobutanoic acid', 'NCCC(O)=O': '3-aminopropanoic acid',
  'COC(C)=O': 'methyl acetate', 'CC(C)OC(=O)CCC': 'propan-2-yl butanoate', 'CCCN': 'propan-1-amine',
  'CCN(CC)CC': 'N,N-diethylethanamine', 'CNC(C)=O': 'N-methylacetamide', 'NC(=O)CCO': '3-hydroxypropanamide',
  'C/C=C/C': '(2E)-but-2-ene', 'C/C=C\\C': '(2Z)-but-2-ene', 'Cl/C=C/Cl': '(E)-1,2-dichloroethene',
  'C/C(Cl)=C/C': '(2Z)-2-chlorobut-2-ene', 'C/C=C/C=C/C': '(2E,4E)-hexa-2,4-diene', 'CC/C(Cl)=C/CO': '(2Z)-3-chloropent-2-en-1-ol',
  // Ethers (P-63.2.2) and benzene rings (P-22.1.3, P-62, P-63, P-65, P-66): toluene and anisole are PINs only unsubstituted.
  'CCOC': 'methoxyethane', 'CC(C)(C)OC': '2-methoxy-2-methylpropane', 'COC1CCCCC1': 'methoxycyclohexane', 'COCCO': '2-methoxyethan-1-ol',
  'CC1=CC=CC=C1': 'toluene', 'CC1=CC=C(Cl)C=C1': '1-chloro-4-methylbenzene', 'COC1=CC=CC=C1': 'anisole', 'COC1=CC=C(Cl)C=C1': '1-chloro-4-methoxybenzene',
  'OC1=CC=C(Cl)C=C1': '4-chlorophenol', 'CNC1=CC=CC=C1': 'N-methylaniline', 'OC(=O)C1=CC=C(C)C=C1': '4-methylbenzoic acid',
  'O=CC1=CC=CC=C1': 'benzaldehyde', 'COC(=O)C1=CC=CC=C1': 'methyl benzoate', 'CC(C)C1=CC=CC=C1': '(propan-2-yl)benzene',
  'CC(=O)C1=CC=CC=C1': '1-phenylethan-1-one', 'OCCC1=CC=CC=C1': '2-phenylethan-1-ol',
};
for (const [smiles, expected] of Object.entries(iupacGold)) assert.equal(iupac.name(iupac.fromSmiles(smiles)).text, expected, smiles);
// 2013: the longer chain beats the unsaturated one, which older books would name 2-ethylpent-1-ene; out of scope, so never asked.
assert.throws(() => iupac.name(iupac.fromSmiles('CCC(=C)CCC')), iupac.Unsupported);
assert(!iupac.name(iupac.fromSmiles('CCCCCC1CC1')).sameParentAsOld, 'Ring-versus-chain questions are filtered out');
const butene = iupac.name(iupac.fromSmiles('C/C=C/CC'));
for (const accepted of ['(2E)-pent-2-ene', '(E)-pent-2-ene', 'trans-2-pentene', 'E-pent-2-ene']) assert(iupac.diagnose(butene, accepted).correct, accepted);
assert(/E\/Z/.test(iupac.diagnose(butene, '(2Z)-pent-2-ene').why), 'Flipped E/Z is diagnosed');
assert(/lowest locants/.test(iupac.diagnose(iupac.name(iupac.fromSmiles('CCCC(C)C')), '4-methylpentane').why), 'Wrong numbering is diagnosed');
assert(/longest chain/.test(iupac.diagnose(iupac.name(iupac.fromSmiles('CCC(C)CC(C)CC')), '2-ethyl-4-methylhexane').why), 'Wrong chain is diagnosed');
assert(/alphabetically/.test(iupac.diagnose(iupac.name(iupac.fromSmiles('CC(Cl)C(Br)C')), '2-chloro-3-bromobutane').why), 'Prefix order is diagnosed');
for (const [smiles, accepted] of [['CCOC', 'ethyl methyl ether'], ['CC1=CC=CC=C1C', 'o-xylene'], ['OC1=CC=C(Cl)C=C1', 'p-chlorophenol'], ['CC1=CC=CC=C1', 'methylbenzene']]) {
  assert(iupac.diagnose(iupac.name(iupac.fromSmiles(smiles)), accepted).correct, accepted);
}
assert.equal(iupac.TIERS.length, 15);
for (const tier of iupac.TIERS) {
  const seen = new Set();
  for (let seed = 1; seed <= 25; seed++) {
    const item = iupac.generate(tier.id, seed * 7919, seen);
    assert(item, `${tier.id}: generates`);
    seen.add(item.result.text);
    assert(iupac.plausible(item.mol) && item.result.sameParentAsOld, `${tier.id}: ${item.result.text}`);
    assert.equal(item.result.stereo.marks.length > 0, tier.id === 'stereo', `${tier.id}: E/Z only in its tier`);
    assert(item.mol.atoms.every(a => Number.isFinite(a.x) && Number.isFinite(a.y)), `${tier.id}: drawn`);
    assert(iupac.diagnose(item.result, item.result.text).correct, `${tier.id}: own name accepted`);
    const wrong = iupac.distractors(item.result, 3, iupac.mulberry32(seed));
    assert(wrong.length >= 1, `${tier.id}: ${item.result.text} has wrong options`);
    for (const option of wrong) assert(!iupac.diagnose(item.result, option).correct, `${tier.id}: ${option} must be wrong`);
    // Pick the structure: the other drawings are named, drawn, and never this compound.
    if (seed % 5 === 0) for (const other of iupac.structureChoices(item.result, 3, iupac.mulberry32(seed))) {
      assert(!iupac.diagnose(item.result, other.result.text).correct, `${tier.id}: ${other.result.text} must be another compound`);
      assert(other.mol.atoms.every(a => Number.isFinite(a.x) && Number.isFinite(a.y)), `${tier.id}: other structure drawn`);
    }
  }
}
assert(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(fs.readFileSync(path.join(root, 'simulations/iupac-naming/index.html'), 'utf8')), 'IUPAC naming must remain standalone');
// Exile Catch-Up, both editions: every file a page and its image list name ships with it, each links home,
// and the patch-note sources (which hold third-party text) are never published.
assert(homepage.includes('href="exile-catch-up/"'), 'Homepage must link to Exile Catch-Up');
const chooser = fs.readFileSync(path.join(root, 'exile-catch-up/index.html'), 'utf8');
for (const href of ['poe1', 'poe2/', '../#for-fun']) assert(chooser.includes(`href="${href}"`), `Exile Catch-Up chooser must link to ${href}`);
for (const [edition, file, home] of [['exile-catch-up', 'poe1.html', '../#for-fun'], ['exile-catch-up/poe2', 'index.html', '../../#for-fun']]) {
  const editionRoot = path.join(root, edition);
  const page = fs.readFileSync(path.join(editionRoot, file), 'utf8');
  assert(page.includes(`href="${home}"`), `${edition} must link back to the homepage`);
  assert(!fs.existsSync(path.join(editionRoot, 'sources')), `${edition} must not publish its sources`);
  const editionFiles = [...page.matchAll(/(?:href|src)="(?!https?:|#)([^"#]+)/g)].map(match => match[1])
    .concat([...fs.readFileSync(path.join(editionRoot, 'data/images.js'), 'utf8').matchAll(/img\('([^']+)'/g)].map(match => `assets/img/${match[1]}`));
  assert(editionFiles.length > 50, `${edition} files`);
  for (const file of editionFiles) assert(fs.existsSync(path.join(editionRoot, file)), `Missing ${edition} file: ${file}`);
}
// Organic mechanisms: every reaction on the index has an animation in the player, and the player has no extras.
const mechIndex = fs.readFileSync(path.join(root, 'simulations/organic-mechanisms/index.html'), 'utf8');
const mechPlayer = fs.readFileSync(path.join(root, 'simulations/organic-mechanisms/play.html'), 'utf8');
const mechKeys = [...mechIndex.matchAll(/^    \['[^\n]*, '([a-z0-9]+)'\],?$/gm)].map(match => match[1]);
const mechModule = { exports: {} };
new Function('module', mechPlayer.match(/<script id="rx-model">([\s\S]*?)<\/script>/)[1])(mechModule);
const mechBuilt = mechModule.exports.list.map(rx => rx.key);
assert.equal(mechKeys.length, 97);
assert.deepEqual([...mechKeys].sort(), [...mechBuilt].sort(), 'Organic mechanisms: index and player must list the same reactions');
console.log('Release checks passed: links, homepage, atom actions, H–Ca configurations, gas-law relationships, molecular geometry/polarity, covalent/ionic bonds, Le Chatelier equilibria, the titration endpoint, acid and base strength, buffers, nuclear decay, reaction energy diagrams, organic mechanisms, IUPAC naming, mirror-image molecules, and atomic orbitals.');
