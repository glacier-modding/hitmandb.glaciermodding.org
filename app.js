'use strict';

const PAGE_SIZE = 50;
const SEARCH_DELAY_MS = 300;
const archivePatterns = {
  base: /^(chunk\d+\.rpkg|.+\.pc_package)$/,
  patch: /patch/,
  language: /lang/,
  dlc: /^dlc/,
};

// Catalog data is loaded once and shared by all views.
let catalog;
let types;
let allTypes;
let buildIds;
let sortedBuildIds;
let firstRelease;

// Request and pagination state
let activeRequest = null;
let total = 0;
let params = new URLSearchParams();
let packageSets = {};
let requestId = 0;
let searchTimer;
let selected;
let pageIndex;
let query = {};
let results = [];

// Initial package pair for the comparison view
const comparison = {};

let filters;

const explorerTitle = document.title;

async function start() {
  const loading = $('loading');
  loading.textContent = 'Connecting to HashSearch…';
  try {
    const response = await fetch('/api/catalog');
    if (!response.ok) throw Error('Catalog unavailable');
    catalog = await response.json();
    types = Object.keys(catalog.stats);
    allTypes = types.filter((type) => type !== 'DEL');
    buildIds = catalog.builds.map((_, index) => index);
    firstRelease = catalog.linked.map((entries) => entries[0]);
    sortedBuildIds = buildIds
      .slice()
      .sort((a, b) => buildVersion(b).localeCompare(buildVersion(a), undefined, { numeric: true }));
    comparison.A = snapshot(39);
    comparison.B = snapshot(11);
    window.addEventListener('hashchange', route);
    route();
  } catch (error) {
    const message = loading.isConnected ? loading : $('main');
    message.textContent = 'Cannot load the HashSearch API. Check the /api/ proxy. ' + error.message;
  }
}

// Show simple glyphs until the Google-hosted icon font is available.
document.fonts?.load('20px "Material Symbols Outlined"').then((faces) => {
  if (faces.length) document.documentElement.classList.add('symbols-ready');
}).catch(() => {
  // Keep the fallback glyphs when external fonts are blocked.
});

function symbol(name, fallback) {
  return `<i class="symbol" aria-hidden="true" data-symbol="${name}">${fallback}</i>`;
}

// Catalog lookups and release labels
const $ = (id) => document.getElementById(id);

const escapeHtml = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const formatNumber = (n) => n.toLocaleString('en-US');

const games = {
  alphaJan2015: 'January Alpha (2015)',
  alphaJuly2015: 'July Alpha (2015)',
  beta: 'HITMAN Beta (2016)',
  h1: 'HITMAN (2016)',
  sa: 'HITMAN Sniper Assassin (2018)',
  h2: 'HITMAN 2 (2018)',
  h3: 'HITMAN 3 (2021)',
};

const pages = {
  explore: 'Explorer',
  repository: 'Repository',
  versions: 'Versions',
  compare: 'Compare',
  locations: 'Locations',
  targets: 'Elusive targets',
  stats: 'Statistics',
  api: 'API',
};

const game = (i) => catalog.versions[catalog.builds[i].versionId][0];

const buildReference = (i) =>
  (catalog.builds[i].serverVersion && 'Server ' + catalog.builds[i].serverVersion) ||
  catalog.builds[i].manifestId ||
  catalog.builds[i].buildVersion ||
  catalog.builds[i].buildId ||
  'Code CL ' +
    catalog.builds[i].codeChangelist +
    ' / Asset CL ' +
    catalog.builds[i].assetChangelist;

const chunk = (n) => catalog.chunks[catalog.packages[n][0]];

const buildPackages = (i) => catalog.builds[i].resourcePackages;

const executableVersion = (i) => catalog.versions[catalog.builds[i].versionId][1];

const labels = (i) =>
  firstRelease[i]
    ? catalog.linked[i].map((r) => r[0])
    : [executableVersion(i) === 'Unversioned' ? 'Unknown version' : executableVersion(i)];

const buildVersion = (i) => labels(i)[0];

const displayVersion = (i) =>
  buildVersion(i) +
  (catalog.linked[i].length > 1 ? ' + ' + (catalog.linked[i].length - 1) + ' more' : '');

function releaseInfo(i) {
  const names = (catalog.builds[i].releaseIds || []).flatMap((id) =>
    (catalog.releases[id].elusiveTargetIds || []).map(
      (t) =>
        '<div class="row">' +
        escapeHtml(catalog.releases[id].version) +
        ' · ' +
        escapeHtml(catalog.targets[t][2]) +
        '<small>' +
        escapeHtml(catalog.targets[t][1]) +
        '</small></div>',
    ),
  );

  return (
    versionDetails(i) +
    (names.length ? '<small>Elusive targets by release</small>' + names.join('') : '')
  );
}

function versionDetails(i) {
  if (catalog.builds[i].serverVersion) {
    const clients = labels(i).filter(label => !label.startsWith('Server '));
    return '<p>' + (clients.length ? 'Game versions · ' + escapeHtml(clients.join(', ')) :
      'No associated game release') + '</p>';
  }
  const x = executableVersion(i);
  const list = catalog.linked[i];

  if (!list.length)
    return x === 'Unversioned' ? '<p>No release link found for this manifest.</p>' : '';
  if (x === 'Unversioned')
    return (
      '<details open><summary>Linked releases (' +
      list.length +
      ')</summary><div class="scroll">' +
      list
        .map(
          ([name, date]) =>
            '<div class="row">' +
            escapeHtml(name) +
            '<small>' +
            escapeHtml(date) +
            '</small></div>',
        )
        .join('') +
      '</div></details>'
    );

  return buildVersion(i).split(' ')[0] !== 'v' + x
    ? '<p>Executable version · ' + escapeHtml(x) + '</p>'
    : '';
}

const title = (i) =>
  games[game(i)] +
  ' · ' +
  buildVersion(i) +
  ' · ' +
  buildReference(i) +
  (catalog.builds[i].source ? ' (old)' : '');

const releaseKey = (i, label) => game(i) + ' ' + label.replace(/^v/, '');

const locationNames = (i, n) => catalog.locations[game(i)]?.[chunk(n).locationKey]?.location || [];

const lower = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, '');

// Shared controls and navigation
const optionList = (a, val) =>
  a
    .map(
      ([k, v]) =>
        '<option value="' +
        escapeHtml(k) +
        '" ' +
        (String(k) === String(val) ? 'selected' : '') +
        '>' +
        escapeHtml(v) +
        '</option>',
    )
    .join('');

const pick = (id, a, val, label) =>
  '<select aria-label="' + label + '" id="' + id + '">' + optionList(a, val) + '</select>';

const gamePick = (g) => pick('game', [['', 'All games'], ...Object.entries(games)], g, 'Game');

const pill = (x, w = false) =>
  '<span class="pill ' + (w ? 'warn' : '') + '">' + escapeHtml(x) + '</span>';

const button = (text, action, cl = '', icon = '') =>
  '<button class="' + cl + '" onclick="' + action + '">' + icon + escapeHtml(text) + '</button>';

const tile = (k, v) =>
  '<div class="tile"><small>' + escapeHtml(k) + '</small><b>' + escapeHtml(v) + '</b></div>';

function screen(page, sub, html) {
  document.title = page === 'explore' ? explorerTitle : pages[page] + ' — HitmanDB';

  requestId++;
  activeRequest?.abort();
  clearTimeout(searchTimer);
  $('nav').innerHTML = Object.entries(pages)
    .map(([k, v]) => '<a class="' + (page === k ? 'on' : '') + '" href="#' + k + '">' + v + '</a>')
    .join('');
  $('main').innerHTML =
    '<small>Glacier &nbsp; / &nbsp; HitmanDB</small><h1>' +
    pages[page] +
    '</h1><p>' +
    sub +
    '</p>' +
    html +
    '<footer>Archive membership includes historical snapshots. A patch omission alone does not establish deletion.</footer>';
  scrollTo(0, 0);
}

let repositorySession;

function route() {
  repositorySession?.abort();
  let [page, args] = location.hash.slice(1).split('?');
  query = Object.fromEntries(new URLSearchParams(args));
  if (page === 'repository') {
    repositorySession = new AbortController();
    repository(repositorySession.signal);
    return;
  }
  (({ versions, locations: places, targets, compare, stats, api })[page] || explore)();
}

function go(o) {
  let hash = '#explore?' + new URLSearchParams(o);
  if (hash === location.hash) route();
  else location.hash = hash;
}

function copy(x, b) {
  const fallback = () => prompt('Copy', x);

  if (!navigator.clipboard) return fallback();
  navigator.clipboard
    .writeText(x)
    .then(() => {
      b.dataset.label ||= b.innerHTML;
      b.classList.add('copied');
      b.innerHTML = symbol('check', '✓') + ' Copied';
      clearTimeout(b.timeout);
      b.timeout = setTimeout(() => {
        b.classList.remove('copied');
        b.innerHTML = b.dataset.label;
      }, 1500);
    })
    .catch(fallback);
}

const typePick = (t) =>
  pick(
    'type',
    [['*', 'All types'], ...types.map((k) => [k, k === 'DEL' ? 'Patch deletions' : k])],
    t,
    'Resource type',
  );

function panel(allowTree = false) {
  const switcher = allowTree ? `
    <div class="view-switch" role="group" aria-label="Result view">
      <button class="tiny" id="listView" onclick="setView('list')">${symbol('list', '☰')} List</button>
      <button class="tiny" id="treeView" onclick="setView('tree')">${symbol('account_tree', '⊢')} Tree</button>
    </div>` : '';

  return `<div class="grid">
    <section class="box">
      <div class="bar cap">
        <small id="count" aria-live="polite">Loading…</small>
        <div class="flex result-actions">
          ${switcher}
          ${exportMenu()}
          <div class="flex" id="pagination">
            <button class="tiny" id="previous" aria-label="Previous page" onclick="page(-1)">${symbol('chevron_left', '←')}</button>
            <span id="page"></span>
            <button class="tiny" id="next" aria-label="Next page" onclick="page(1)">${symbol('chevron_right', '→')}</button>
          </div>
        </div>
      </div>
      <div class="list" id="rows"></div>
    </section>
    <aside class="box pad" id="detail">Select a resource</aside>
  </div>`;
}

// Multi-select filters
function multi(id, name) {
  return (
    '<div class="multi"><button id="' +
    id +
    'Btn" aria-expanded="false" onclick="toggleMenu(this)">' +
    name +
    '</button><div class="menu" hidden><input aria-label="Find ' +
    name +
    '" placeholder="Find ' +
    name +
    '…"><button class="tiny">Clear selection</button><div class="choices" id="' +
    id +
    '"></div></div></div>'
  );
}

function toggleMenu(b) {
  const menu = b.nextElementSibling;
  const open = menu.hidden;
  closeMenus();
  menu.hidden = !open;
  b.setAttribute('aria-expanded', open);
  if (open) menu.querySelector('input').focus();
}

function closeMenus() {
  for (let m of document.querySelectorAll('.menu')) {
    m.hidden = true;
    m.previousElementSibling.setAttribute('aria-expanded', 'false');
  }
}

const repositories = $('repositories');

document.addEventListener('click', (e) => {
  if (!e.target.closest('.multi')) closeMenus();
  if (!repositories.contains(e.target) || e.target.closest('a')) repositories.open = false;
});

document.addEventListener('focusin', (event) => {
  if (!repositories.contains(event.target)) repositories.open = false;
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeMenus();
    if (repositories.open) {
      repositories.open = false;
      repositories.querySelector('summary').focus();
    }
  }

  if (document.querySelector('dialog[open]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && $('q')) {
    e.preventDefault();
    closeMenus();
    $('q').focus();
    $('q').select();
  }
});

function populate(id, items, label) {
  const root = $(id);
  const menu = root.parentElement;
  const find = menu.querySelector('input');
  const set = filters[id];
  const b = $(id + 'Btn');
  let valid = new Map(items);

  for (let k of set) if (!valid.has(k)) set.delete(k);
  let pos = root.scrollTop;
  root.innerHTML = items
    .map(
      ([k, name]) =>
        '<label><input type="checkbox" value="' +
        escapeHtml(k) +
        '" ' +
        (set.has(k) ? 'checked' : '') +
        '>' +
        escapeHtml(name) +
        '</label>',
    )
    .join('');
  find.oninput = () => {
    for (let l of root.children)
      l.hidden = !l.textContent.toLowerCase().includes(find.value.toLowerCase());
  };
  find.oninput();
  root.scrollTop = pos;
  b.textContent =
    (set.size === 0
      ? 'All ' + label
      : set.size === 1
        ? valid.get([...set][0])
        : set.size + ' ' + label);
  b.insertAdjacentHTML('beforeend', symbol('expand_more', '▾'));
  b.classList.toggle('chosen', !!set.size);
  root.onchange = (e) => {
    let x = e.target;
    set[x.checked ? 'add' : 'delete'](x.value);
    search();
  };
  menu.querySelector('button').onclick = () => {
    set.clear();
    find.value = '';
    search();
  };
}

function storefrontPicker(includeDynamic = true) {
  return pick(
    'store',
    [
      ['', 'All storefronts'],
      ['steam', 'Steam'],
      ['epicGames', 'Epic Games'],
      ['gog', 'GOG'],
      ['internal', 'Internal builds'],
      ...(includeDynamic ? [['dynamic', 'Dynamic RPKGs']] : []),
    ],
    '',
    'Storefront',
  );
}

// Use the same chevron for native selects and multi-select buttons.
function filterSelect(control) {
  return `<div class="filter-select">${control}${symbol('expand_more', '▾')}</div>`;
}

function filterPicker(...args) {
  return filterSelect(pick(...args));
}

// Explorer
function primaryFilters() {
  return (
    '<div class="find"><input type="search" id="q" aria-label="Search resources" placeholder="Search hashes, paths or filenames…" value="' +
    escapeHtml(query.q) +
    '"><small id="busy">Ctrl + K</small></div>' +
    '<div class="tools filters">' +
    filterSelect(gamePick(query.g || '')) +
    multi('versionsList', 'versions') +
    multi('locationsList', 'locations') +
    multi('typeList', 'types') +
    filterPicker(
      'known',
      [
        ['', 'All paths'],
        ['yes', 'Known'],
        ['no', 'Unknown'],
      ],
      query.k,
      'Path status',
    ) +
    '<button id="more" aria-expanded="false">More filters</button>' +
    button('Reset', 'go({})') +
    '</div>'
  );
}

function advancedFilters() {
  return (
    '<div id="advanced" hidden><div class="tools">' +
    filterSelect(storefrontPicker(false)) +
    filterPicker(
      'kind',
      [
        ['', 'All package types'],
        ['base', 'Base'],
        ['patch', 'Patch'],
        ['dlc', 'DLC'],
        ['language', 'Language'],
        ['dynamic', 'Dynamic RPKGs'],
      ],
      '',
      'Package type',
    ) +
    filterPicker('serverVersion', [], '', 'Server version') +
    filterPicker('archive', [], '', 'Archive') +
    filterPicker(
      'status',
      [
        ['', 'Present'],
        ['DEL', 'Deleted'],
      ],
      query.t === 'DEL' ? 'DEL' : '',
      'Resource status',
    ) +
    filterPicker(
      'et',
      [
        ['', 'All elusive targets'],
        ...catalog.targets
          .map(([id, c, name], i) => [i, name + ' · ' + c])
          .filter(([i]) => catalog.targets[i][1] && lower(catalog.targets[i][1])),
      ],
      '',
      'Elusive Target',
    ) +
    filterPicker(
      'dynamic',
      [
        ['', 'Any distribution'],
        ['yes', 'In dynamic RPKGs'],
        ['no', 'Regular only'],
      ],
      '',
      'Distribution',
    ) +
    filterPicker(
      'exclusive',
      [
        ['', 'Any game coverage'],
        ['one', 'Exclusive to one game'],
        ['multi', 'Shared across games'],
      ],
      '',
      'Game exclusivity',
    ) +
    '</div><p>Location filters match archives, including shared content. ETs match codenames in known paths. Deleted hashes are untyped. Exclusivity uses the games in this snapshot.</p></div><div id="extra"></div>'
  );
}

function explore() {
  if (!catalog.builds[query.b]) delete query.b;
  if (!catalog.packages[query.n]) delete query.n;

  filters = {
    versionsList: new Set(),
    locationsList: new Set(),
    typeList: new Set(query.t && query.t !== '*' && query.t !== 'DEL' ? [query.t] : []),
  };

  screen(
    'explore',
    'Search by hash, path or filename. Select multiple values within a filter to include any of them.',
    primaryFilters() + advancedFilters() + panel(true),
  );

  let scope =
    query.b !== undefined
      ? title(+query.b)
      : query.n !== undefined
        ? chunk(+query.n).name + ' · Package ' + query.n
        : query.loc
          ? games[query.g] + ' · ' + query.loc
          : '';
  if (scope) {
    $('extra').innerHTML = pill(scope) + ' ' + button('Clear scope', 'go({})', 'tiny');
    $('game').disabled = query.b !== undefined || !!query.loc;
  }

  $('more').onclick = () => {
    let a = $('advanced');
    a.hidden = !a.hidden;
    $('more').setAttribute('aria-expanded', !a.hidden);
  };

  if (query.archive)
    $('archive').innerHTML = optionList([[query.archive, query.archive]], query.archive);
  if (query.et !== undefined && catalog.targets[query.et]) $('et').value = query.et;
  if (query.t === 'DEL' || query.archive || query.et !== undefined) $('more').click();

  for (let k of [
    'game',
    'store',
    'known',
    'archive',
    'kind',
    'serverVersion',
    'status',
    'exclusive',
    'dynamic',
    'et',
  ])
    $(k).onchange = search;

  $('q').onkeydown = (e) => {
    if (e.key === 'Enter') search();
  };

  $('q').oninput = (e) => {
    clearTimeout(searchTimer);
    requestId++;
    activeRequest?.abort();
    if (!e.target.value || e.inputType === 'insertFromPaste') search();
    else searchTimer = setTimeout(search, SEARCH_DELAY_MS);
  };

  search();
}

function matchingPackages(buildIds, selectedVersions, kind) {
  const matches = [];

  for (const buildId of buildIds) {
    if (
      selectedVersions.size &&
      !labels(buildId).some((label) => selectedVersions.has(releaseKey(buildId, label)))
    )
      continue;
    for (const packageId of buildPackages(buildId)) {
      const archive = chunk(packageId);
      if (query.loc && archive.locationKey !== query.loc) continue;
      if (query.n !== undefined && packageId !== Number(query.n)) continue;
      if (kind === 'dynamic' && !catalog.builds[buildId].serverVersion) continue;
      if (archivePatterns[kind] && !archivePatterns[kind].test(archive.name)) continue;
      matches.push([buildId, packageId]);
    }
  }

  return matches;
}

// Each filter depends on the options still available after the preceding filters.
function refreshArchiveOptions(g, store, kind) {
  const { versionsList: selectedVersions, locationsList: selectedLocations } = filters;
  const server = $('serverVersion');
  const showServers = kind === 'dynamic';
  server.parentElement.hidden = !showServers;
  const servers = sortedBuildIds.filter(i => !g || game(i) === g)
    .map(i => catalog.builds[i].serverVersion).filter(Boolean)
    .sort((a,b) => b.localeCompare(a, 'en', { numeric:true }));
  server.innerHTML = optionList([['', 'All server versions'], ...servers.map(v => [v,v])],
    showServers ? server.value : '');
  const builds = sortedBuildIds.filter(
    (i) =>
      (!server.value || catalog.builds[i].serverVersion === server.value) &&
      (kind !== 'dynamic' || catalog.builds[i].serverVersion) &&
      (!g || game(i) === g) &&
      (!store || (catalog.builds[i].storefront || 'internal') === store) &&
      (query.b === undefined || i === +query.b),
  );
  populate(
    'versionsList',
    [
      ...new Map(
        builds.flatMap((i) =>
          labels(i).map((label) => [
            releaseKey(i, label),
            (g ? '' : games[game(i)] + ' · ') + label,
          ]),
        ),
      ),
    ],
    'versions',
  );

  const pairs = matchingPackages(builds, selectedVersions, kind);
  const names = [...new Set(pairs.flatMap(([i, n]) => locationNames(i, n)))].sort();
  populate(
    'locationsList',
    names.map((x) => [x, x]),
    'locations',
  );
  let candidates = new Set(
    pairs
      .filter(
        ([i, n]) =>
          !selectedLocations.size || locationNames(i, n).some((l) => selectedLocations.has(l)),
      )
      .map((r) => r[1]),
  );

  const archives = [...new Set([...candidates].map((n) => chunk(n).name))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  $('archive').innerHTML = optionList(
    [['', 'All archives'], ...archives.map((x) => [x, x])],
    $('archive').value,
  );

  return $('archive').value;
}

function search() {
  clearTimeout(searchTimer);
  const g = $('game').value;
  const kind = $('kind').value;
  $('store').disabled = kind === 'dynamic';
  const store = $('store').disabled ? '' : $('store').value;
  const deletions = $('status').value === 'DEL';
  const exclusivity = $('exclusive').value;
  const archive = refreshArchiveOptions(g, store, kind);
  populate(
    'typeList',
    allTypes.map((x) => [x, x]),
    'types',
  );

  $('typeListBtn').disabled = $('known').disabled = $('et').disabled = deletions;
  if (deletions) $('typeListBtn').textContent = 'Untyped';
  const et = deletions ? '' : $('et').value;
  $('dynamic').disabled = deletions || !catalog.dynamicCount;
  if (!catalog.dynamicCount) $('dynamic').options[0].textContent = 'No dynamic RPKGs';
  $('known').disabled = deletions || et !== '';
  let n = [store, kind, $('serverVersion').value, archive, exclusivity, deletions, et, $('dynamic').value].filter(
    Boolean,
  ).length;
  $('more').innerHTML = 'More filters' + (n ? ' (' + n + ')' : '') + symbol('expand_more', '▾');
  $('busy').textContent = 'Searching…';

  return requestPage(searchParameters({ g, store, kind, exclusivity, archive, deletions, et }), 0);
}

function searchParameters({ g, store, kind, exclusivity, archive, deletions, et }) {
  const {
    versionsList: selectedVersions,
    locationsList: selectedLocations,
    typeList: selectedTypes,
  } = filters;
  const args = new URLSearchParams();

  function set(key, v) {
    if (v !== '' && v != null) args.set(key, v);
  }

  set('game', g);
  set('store', store);
  set('kind', kind);
  set('serverVersion', $('serverVersion').value);
  set('exclusive', exclusivity);
  set('archive', archive);
  set('location_key', query.loc);
  set('build', query.b);
  set('package', query.n);

  for (const label of selectedVersions) {
    // Include the game in each selected version so identical version strings stay distinct.
    args.append('release', label);
  }
  for (const loc of selectedLocations) args.append('location', loc);

  if (deletions) args.set('status', 'DEL');
  else {
    for (const t of selectedTypes) args.append('type', t);
    set('known', et === '' ? $('known').value : 'yes');
    set('dynamic', $('dynamic').value);
    if (et !== '') set('et', catalog.targets[et][1]);
  }

  return args;
}

// Pagination and request cancellation
async function requestPage(args, index) {
  const token = ++requestId;
  activeRequest?.abort();
  activeRequest = new AbortController();
  const busy = $('busy');
  if (busy) busy.textContent = 'Searching…';

  params = new URLSearchParams(args);
  if (index === 0) {
    const term = $('q').value.trim();
    if (term) params.set('q', term);
    else params.delete('q');
  }

  const showTree = Boolean($('treeView')) && explorerView === 'tree';
  if ($('treeView')) {
    $('listView').setAttribute('aria-pressed', String(!showTree));
    $('treeView').setAttribute('aria-pressed', String(showTree));
  }
  $('pagination').hidden = showTree;
  $('rows').classList.toggle('path-tree', showTree);
  bindExportMenu(activeRequest.signal, exportResources);
  if (showTree) return loadTree(activeRequest.signal);

  const url = new URLSearchParams(params);
  url.set('offset', index * PAGE_SIZE);
  url.set('limit', PAGE_SIZE);

  $('count').textContent = 'Loading…';
  const controls = [$('previous'), $('next')];
  controls.forEach((b) => (b.disabled = true));

  try {
    const endpoint = params.has('mode') ? 'compare' : 'search';
    const res = await fetch('/api/' + endpoint + '?' + url, { signal: activeRequest.signal });
    const data = await res.json();
    if (token !== requestId) return;
    if (!res.ok) throw Error(data.error || 'Search failed');
    total = data.total;
    pageIndex = index;
    packageSets = {};
    results = data.results.map(resourceRecord);
    renderPage();
    $('resultsExport').disabled = !total;
    $('previous').disabled = pageIndex === 0;
    $('next').disabled = (pageIndex + 1) * PAGE_SIZE >= total;
  } catch (error) {
    if (token === requestId && error.name !== 'AbortError') {
      $('count').textContent = 'Search failed';
      $('rows').textContent = error.message;
      $('detail').textContent = 'Check the server and retry.';
    }
  } finally {
    if (token === requestId && busy) busy.textContent = 'Ctrl + K';
  }
}

function page(delta) {
  const target = pageIndex + delta;
  if (target >= 0 && target * PAGE_SIZE < total) return requestPage(params, target);
}

// Path tree. All branches share the current search's cancellation signal.
let explorerView = 'list';
try {
  if (localStorage.getItem('hitmandb.view') === 'tree') explorerView = 'tree';
} catch {
  // Storage can be disabled in private browsing.
}

function setView(view) {
  if (explorerView === view) return;
  explorerView = view;
  try {
    localStorage.setItem('hitmandb.view', view);
  } catch {
    // Keep the selection for this session.
  }
  search();
}

function resourceRecord(resource) {
  const { hash, path, packageSetId, type, markedDynamic, resourcePackages } = resource;
  packageSets[packageSetId] = resourcePackages;
  return [hash, path, packageSetId, type, markedDynamic];
}

async function loadTree(signal) {
  results = [];
  packageSets = {};
  $('rows').replaceChildren();
  $('rows').scrollTop = 0;
  $('count').textContent = 'Loading…';
  $('detail').textContent = 'Expand a folder and select a resource to see its details.';
  await loadBranch($('rows'), '', 0, signal);
  if (!signal.aborted) $('busy').textContent = 'Ctrl + K';
}

function folderNode({ name, folder, count }, signal) {
  const node = document.createElement('details');
  const summary = document.createElement('summary');
  summary.innerHTML = `${symbol('chevron_right', '›')}
    ${symbol('folder', '□')}${symbol('folder_open', '▱')}
    <span class="node-name">${escapeHtml(name)}</span>
    <span class="num mut">${formatNumber(count)}</span>`;
  summary.title = folder === 'unknown' ? name : folder;
  const children = document.createElement('div');
  children.className = 'branch';
  node.append(summary, children);
  node.ontoggle = () => {
    if (node.open && !children.childElementCount && !signal.aborted) {
      loadBranch(children, folder, 0, signal);
    }
  };
  return node;
}

function fileNode(resource) {
  const node = document.createElement('button');
  node.className = 'row tree-file';
  node.title = resource.path || resource.hash;
  node.innerHTML = `${pill(resource.type, resource.type === 'DEL')}
    <span class="node-name">${resource.path ? fileLabel(resource.path, resource.type) : resource.hash}</span>
    ${resource.path ? '<span class="hash mut">' + resource.hash + '</span>' : ''}`;
  node.onclick = () => {
    $('rows').querySelector('.active')?.classList.remove('active');
    node.classList.add('active');
    showResource(resourceRecord(resource));
  };
  return node;
}

async function loadBranch(container, folder, offset, signal) {
  const url = new URLSearchParams(params);
  if (folder) url.set('folder', folder);
  url.set('offset', offset);
  url.set('limit', PAGE_SIZE);

  const status = document.createElement('div');
  status.className = 'branch-status';
  status.textContent = 'Loading…';
  container.append(status);

  try {
    const response = await fetch('/api/tree?' + url, { signal });
    if (!response.ok) throw Error('Could not load this folder.');
    const data = await response.json();
    if (signal.aborted) return;

    if (!folder) {
      total = data.total;
      $('count').textContent = formatNumber(total) + (total === 1 ? ' result' : ' results');
      $('resultsExport').disabled = !total;
    }
    if (!data.total) {
      status.textContent = 'No entries match these filters.';
      return;
    }

    // Keep folders ahead of files when more pages arrive.
    const firstFile = container.querySelector(':scope > .tree-file') || status;
    for (const child of data.folders) container.insertBefore(folderNode(child, signal), firstFile);
    for (const file of data.results) container.insertBefore(fileNode(file), status);

    const nextOffset = offset + PAGE_SIZE;
    if (nextOffset < Math.max(data.folderCount, data.fileCount)) {
      status.replaceChildren(branchButton('Load more', nextOffset));
    } else {
      status.remove();
    }
  } catch (error) {
    if (signal.aborted) return;
    if (!folder) $('count').textContent = 'Tree unavailable';
    status.replaceChildren('Could not load entries. ', branchButton('Retry', offset));
  }

  function branchButton(label, start) {
    const action = document.createElement('button');
    action.className = 'tiny';
    action.textContent = label;
    action.onclick = () => {
      status.remove();
      loadBranch(container, folder, start, signal);
    };
    return action;
  }
}

// Resource rows and details
function fileLabel(path, k) {
  if (!path) return k === 'DEL' ? 'Patch deletion' : 'Unknown path';
  const refs = Array.from(path.matchAll(/\[([^\[\]]+)\]/g), (m) => m[1]);
  const basename = (x) => x.slice(x.lastIndexOf('/') + 1);
  const parts = refs.filter((x) => !x.endsWith('.aspect'));
  if (parts.length && refs.some((x) => x.endsWith('.aspect'))) {
    return (
      '<b class="aspectFiles">' + parts.map((x) => escapeHtml(basename(x))).join(' · ') + '</b>'
    );
  }
  return '<b>' + escapeHtml(basename(refs[0] || path.split('].pc_')[0])) + '</b>';
}

function resultRow([hash, path, setId, type], index) {
  return `<button class="row" onclick="detail(${index})">
  ${pill(type, type === 'DEL')}
  <span class="hash">${hash}</span>
  <span class="file">${fileLabel(path, type)}<span>${escapeHtml(path || '—')}</span></span>
  <span class="num mut">${countLabel(packageSets[setId].length, 'RPKG')}</span>
 </button>`;
}

function renderPage() {
  $('page').textContent =
    (total ? pageIndex + 1 : 0) + ' / ' + formatNumber(Math.ceil(total / PAGE_SIZE));
  $('count').textContent = formatNumber(total) + (total === 1 ? ' result' : ' results');
  $('rows').innerHTML =
    results.map(resultRow).join('') || '<p class="pad">No entries match these filters.</p>';
  $('rows').scrollTop = 0;
  if (results.length) detail(0);
  else $('detail').textContent = 'No resource selected';
}

function releaseBounds(builds) {
  const records = builds.flatMap((i) => labels(i))
    .filter((x) => x !== 'Unknown version' && !x.startsWith('Server '));
  if (!records.length) return 'Release unknown';

  const rank = (x) => {
    const m = x.match(/(\d+)\.(\d+)\.(\d+)(?:\s*\((pre|hotfix|build) (\d+)\))?/);
    return m
      ? [+m[1], +m[2], +m[3], m[4] === 'pre' ? -1 : m[4] ? 1 : 0, +m[5] || 0]
      : [0, 0, 0, 0, 0];
  };

  const list = [...new Set(records.map((x) => x.replace(/^v/, '')))].sort((a, b) => {
    const x = rank(a);
    const y = rank(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  });

  return (
    (list.length === 1
      ? 'Recorded · ' + list[0]
      : 'First · ' + list[0] + '  /  Last · ' + list.at(-1)) +
    (builds.some((i) => buildVersion(i) === 'Unknown version') ? ' · Other releases unknown' : '')
  );
}

function archiveGroups(packageIds) {
  const groups = new Map();
  const sorted = [...packageIds].sort((a, b) =>
    chunk(a).name.localeCompare(chunk(b).name, 'en', { numeric: true }),
  );

  for (const id of sorted) {
    const { name, locationKey } = chunk(id);
    const key = locationKey || name;
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key).add(name);
  }

  return groups;
}

function archiveGroup(gameId, type, key, archives) {
  const record = catalog.locations[gameId]?.[key];
  const places = record?.location?.join(' / ');
  const packNames = { dlc15: 'Special Assignments Pack 1', dlc18: 'Special Assignments Pack 2' };
  const pack = gameId === 'h2' ? packNames[key] : null;
  const heading = key === 'dynamic' ? 'Dynamic RPKGs' : pack || places || record?.name || key;
  const metadata = [places, record?.name, record?.codename].filter(
    (value) => value && value !== heading,
  );
  const subtitle = escapeHtml([...new Set(metadata)].join(' · '));
  const links = [...archives].map((file) => {
    const params = new URLSearchParams({ g: gameId, archive: file, t: type });
    return `<a title="Filter Explorer by ${escapeHtml(file)}" href="#explore?${escapeHtml(params)}">${escapeHtml(file)}</a>`;
  });

  return `<div class="archiveGroup">
   <strong>${escapeHtml(heading)}</strong>
   ${subtitle ? '<div class="bounds">' + subtitle + '</div>' : ''}
   <div class="archives">${links.join('')}</div>
 </div>`;
}

function countLabel(value, label) {
  return formatNumber(value) + ' ' + label + (value === 1 ? '' : 's');
}

function membership(setId, type, matchingBuilds) {
  const packageIds = new Set(packageSets[setId]);
  const groups = Object.keys(games).filter((key) => matchingBuilds.some((id) => game(id) === key));
  const totals = [
    countLabel(packageIds.size, 'RPKG'),
    countLabel(groups.length, 'game'),
  ];

  const sections = groups.map((gameId) => {
    const builds = matchingBuilds.filter((id) => game(id) === gameId);
    const packages = new Set(builds.flatMap(buildPackages).filter((id) => packageIds.has(id)));
    const expanded = groups.length === 1 || $('game')?.value === gameId;
    const archives = [...archiveGroups(packages)].map(([key, files]) =>
      archiveGroup(gameId, type, key, files),
    );
    return `<details class="gameGroup"${expanded ? ' open' : ''}>
    <summary>${games[gameId]}<span>${countLabel(packages.size, 'RPKG')}</span></summary>
    <div class="bounds">${escapeHtml(releaseBounds(builds))}</div>
    ${archives.join('')}
  </details>`;
  });

  return `<section class="membership">
  <small>${type === 'DEL' ? 'Deleted by' : 'Recorded in'}</small>
  <div class="totals">${totals.join(' · ')}</div>
  ${sections.join('')}
 </section>`;
}

function historyRow(buildId, groups, selectedArchive) {
  const lines = [];
  for (const [key, files] of groups) {
    if (selectedArchive && !files.has(selectedArchive)) continue;

    const places = catalog.locations[game(buildId)]?.[key]?.location?.join(', ');
    const location = places ? '<span class="mut">' + escapeHtml(places) + '</span> &middot; ' : '';
    const names = selectedArchive || [...files].join(', ');
    lines.push(location + '<code>' + escapeHtml(names) + '</code>');
  }

  return `<button class="row" onclick="go({b:${buildId},t:selected[3]})">
  <span>${games[game(buildId)]} · ${escapeHtml(labels(buildId).join(', '))}<br>
  <small>${escapeHtml(catalog.builds[buildId].storefront || 'internal')} · ${escapeHtml(buildReference(buildId))}</small><br>
  ${lines.join('<br>')}</span> ${symbol('arrow_outward', '↗')}
 </button>`;
}

function buildHistory(builds, packageIds) {
  const stores = { steam: 'Steam', epicGames: 'Epic Games', gog: 'GOG', internal: 'Internal', dynamic: 'Dynamic' };
  const groups = new Map();
  const filenames = new Map();
  for (const i of builds) {
    const archives = archiveGroups(buildPackages(i).filter((id) => packageIds.has(id)));
    groups.set(i, archives);
    filenames.set(i, [...archives.values()].flatMap((files) => [...files]));
  }

  const filters = [
    { id: 'historyGame', label: 'games', values: (i) => [game(i)], names: games },
    {
      id: 'historyStore',
      label: 'storefronts',
      values: (i) => [catalog.builds[i].storefront || 'internal'],
      names: stores,
    },
    { id: 'historyVersion', label: 'versions', values: labels },
    { id: 'historyArchive', label: 'RPKGs', values: (i) => filenames.get(i) },
  ];
  const controls = $('historyControls');
  const reset = $('historyReset');
  const list = $('historyRows');
  const dates = new Map(builds.map((i) => [i, firstRelease[i]?.[1] || '']));

  for (const filter of filters) {
    controls.insertAdjacentHTML(
      'beforeend',
      filterPicker(filter.id, [], '', 'History ' + filter.label),
    );
    filter.select = $(filter.id);
  }

  controls.append($('historyOrder').parentElement);

  const matches = (i, skip) =>
    filters.every(({ select, values }) =>
      select === skip || !select.value || values(i).includes(select.value),
    );

  function render() {
    for (const { select, values, names, label } of filters) {
      const available = builds.filter((i) => matches(i, select));
      const options = [...new Set(available.flatMap(values))];
      select.parentElement.hidden = options.length <= 1 && !select.value;
      select.innerHTML = optionList(
        [['', 'All ' + label], ...options.map((key) => [key, names?.[key] || key])],
        select.value,
      );
    }

    const rows = builds.filter((i) => matches(i));
    const oldest = $('historyOrder').value === 'oldest';
    rows.sort((a, b) => {
      const left = dates.get(a);
      const right = dates.get(b);
      if (!left || !right) return Number(!left) - Number(!right);
      return oldest ? left.localeCompare(right) : right.localeCompare(left);
    });

    const active = filters.some(({ select }) => select.value);
    reset.hidden = !active && !oldest;
    $('historyCount').textContent = active ? rows.length + ' of ' + builds.length : builds.length;
    const archive = $('historyArchive').value;
    list.innerHTML = rows.map((i) => historyRow(i, groups.get(i), archive)).join('');
    list.scrollTop = 0;
  }

  controls.hidden = builds.length < 2 && (filenames.get(builds[0])?.length || 0) < 2;
  $('historyOrder').parentElement.hidden = builds.length < 2;
  controls.onchange = render;
  reset.onclick = () => {
    for (const { select } of filters) select.value = '';
    $('historyOrder').value = 'newest';
    render();
  };
  render();
}

function detail(index) {
  Array.from($('rows').children).forEach((row, id) => row.classList.toggle('active', index === id));
  showResource(results[index]);
}

function showResource(record) {
  selected = record;
  const [hash, path, setId, type, dynamic] = selected;
  const packageIds = new Set(packageSets[setId]);
  const builds = sortedBuildIds.filter((id) =>
    buildPackages(id).some((packageId) => packageIds.has(packageId)),
  );
  const requestedServer = $('serverVersion')?.value;
  const requestedPackage = query.n ?? (comparison.B && location.hash.startsWith('#compare') &&
    packageIds.has(comparison.B.id) ? comparison.B.id : undefined);
  const requestedGame = $('game')?.value;
  const requestedArchive = $('archive')?.value;
  const matchesPackage = n => packageIds.has(n) &&
    (!requestedArchive || chunk(n).name === requestedArchive) &&
    (requestedPackage === undefined || n === Number(requestedPackage));
  const repoBuild = type === 'REPO' ? builds.find(i =>
    (!requestedServer || catalog.builds[i].serverVersion === requestedServer) &&
    (!requestedGame || game(i) === requestedGame) &&
    (query.b === undefined || i === Number(query.b)) &&
    buildPackages(i).some(matchesPackage)
  ) : undefined;
  const repoPackage = repoBuild === undefined ? undefined :
    buildPackages(repoBuild).filter(matchesPackage).at(-1);
  const fallback = type === 'DEL' ? 'Untyped deletion' : 'Unknown path';

  $('detail').innerHTML = `
 <div class="bar"><small>Resource details</small>${pill(type)}${dynamic ? pill('Dynamic') : ''}</div>
 <h2 class="hash">${hash}</h2>
 <pre>${escapeHtml(path || fallback)}</pre>
 <div class="flex">
  ${button('Copy hash', 'copy(selected[0],this)', 'tiny', symbol('content_copy', '⧉') + ' ')}
  ${path ? button('Copy path', 'copy(selected[1],this)', 'tiny', symbol('content_copy', '⧉') + ' ') : ''}
 </div>
 ${repoPackage !== undefined ? '<p><a href="#repository?package=' + repoPackage + '&build=' + repoBuild + '">Browse repository ' + symbol('arrow_outward','↗') + '</a></p>' : ''}
 ${membership(setId, type, builds)}
 <div class="bar">
  <small aria-live="polite">Build history · <span id="historyCount"></span></small>
  <button class="tiny" id="historyReset" hidden>Reset filters</button>
 </div>
 <div id="historyControls">
  ${filterPicker('historyOrder', [['newest', 'Newest first'], ['oldest', 'Oldest first']], 'newest', 'Release date order')}
 </div>
 <div class="scroll" id="historyRows"></div>`;
  buildHistory(builds, packageIds);
}

// Shared by Explorer, Compare and Repository.
function exportMenu() {
  return `<div id="exportControl">
  <button id="resultsExport" class="tiny" aria-expanded="false" aria-controls="exportMenu" disabled>
    ${symbol('download', '↓')}<span id="exportLabel">Export</span>${symbol('expand_more', '⌄')}
  </button>
  <div id="exportMenu" role="group" aria-label="Export filtered results" hidden>
    <button class="tiny" data-format="json">${symbol('data_object', '{}')} JSON · Results</button>
    <button class="tiny" data-format="csv">${symbol('table_view', '▦')} CSV · Summary</button>
  </div>
</div>`;
}

function saveFile(value, file, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([value], { type }));
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

function bindExportMenu(lifetime, runExport) {
  const control = $('exportControl');
  const trigger = $('resultsExport');
  const label = $('exportLabel');
  const menu = $('exportMenu');
  const items = [...menu.querySelectorAll('button')];
  let current;

  function closeExportMenu() {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  }

  function resetExport() {
    current?.abort();
    current = null;
    label.textContent = 'Export';
    trigger.title = 'Export all filtered results';
    trigger.removeAttribute('aria-label');
  }

  trigger.disabled = true;
  resetExport();
  lifetime.addEventListener('abort', () => {
    resetExport();
    closeExportMenu();
    trigger.disabled = true;
  }, { once: true });

  trigger.onclick = () => {
    if (current) return resetExport();
    if (!menu.hidden) return closeExportMenu();
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    items[0].focus({ preventScroll: true });
  };

  for (const item of items) {
    item.onclick = async () => {
      closeExportMenu();
      trigger.focus({ preventScroll: true });
      current = new AbortController();
      const { signal } = current;
      trigger.title = 'Cancel export';
      trigger.setAttribute('aria-label', 'Cancel export');
      label.textContent = '0%';
      try {
        await runExport(item.dataset.format, signal, (text) => {
          if (!signal.aborted) label.textContent = text;
        });
      } catch (error) {
        if (!signal.aborted) $('count').textContent = 'Export failed. Please retry.';
      } finally {
        if (!signal.aborted) resetExport();
      }
    };
  }

  control.onkeydown = (event) => {
    if (menu.hidden) return;
    if (event.key === 'Escape') {
      closeExportMenu();
      trigger.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      items[(items.indexOf(event.target) + delta + items.length) % items.length].focus();
    } else return;
    event.preventDefault();
  };
  const dismiss = (event) => {
    if (!menu.hidden && !control.contains(event.target)) closeExportMenu();
  };
  for (const type of ['pointerdown', 'focusin']) {
    document.addEventListener(type, dismiss, { signal: lifetime });
  }
}

// Serialize each page separately to avoid constructing one huge JSON string.
async function exportPages(file, signal, progress, loadPage, jsonRow, csvHeader, csvRow) {
  const csv = file.endsWith('.csv');
  const chunks = [csv ? csvHeader : '['];
  let offset = 0;
  let total;
  do {
    const page = await loadPage(offset, 250);
    if (signal.aborted) return;
    total ??= page.total;
    if (page.total !== total || (!page.results.length && offset < total)) {
      throw Error('Result set changed during export');
    }
    const lines = page.results.map(csv ? csvRow : (row) => JSON.stringify(jsonRow(row)));
    if (lines.length) {
      const separator = csv ? '\r\n' : ',\n';
      const prefix = csv || offset ? separator : '\n';
      chunks.push(new Blob([prefix, lines.join(separator)]));
    }
    offset += lines.length;
    progress((total ? Math.round((offset / total) * 100) : 100) + '%');
  } while (offset < total);
  if (!csv) chunks.push('\n]');
  saveFile(new Blob(chunks), file, csv ? 'text/csv' : 'application/json');
}

async function exportResources(format, signal, progress) {
  const args = new URLSearchParams(params);
  if (format === 'csv') {
    const response = await fetch('/api/export?' + args, { signal });
    if (!response.ok) throw Error('CSV export failed');
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (signal.aborted) return;
      if (done) break;
      chunks.push(new Blob([value]));
      bytes += value.byteLength;
      progress((bytes / 1048576).toFixed(1) + ' MB');
    }
    saveFile(new Blob(chunks), 'hitmandb.csv', 'text/csv;charset=utf-8');
    return;
  }

  const endpoint = args.has('mode') ? 'compare' : 'search';
  async function loadPage(offset, limit) {
    args.set('offset', offset);
    args.set('limit', limit);
    const response = await fetch('/api/' + endpoint + '?' + args, { signal });
    if (!response.ok) throw Error('JSON export failed');
    return response.json();
  }

  return exportPages('hitmandb-' + endpoint + '.json', signal, progress, loadPage,
    ({ hash, type, path, resourcePackages }) => ({
      hash, type, path, resourcePackageCount: resourcePackages.length,
    }),
  );
}

// Versions and build details
function versions() {
  screen(
    'versions',
    'Browse game builds and dynamic RPKGs by client or server version. Steam DLC releases follow patch history, including unchanged manifests. Select a record for its linked releases.',
    '<div class="tools">' +
      gamePick('') +
      '<input id="q" placeholder="Game or server version, manifest or depot ID…" aria-label="Filter builds">' +
      storefrontPicker() +
      '</div><div class="grid"><div class="box"><div class="cap" id="count"></div><div class="list" id="rows"></div></div><aside class="box pad" id="detail"></aside></div>',
  );

  function fill() {
    let a = sortedBuildIds.filter(
      (i) =>
        (!$('game').value || game(i) === $('game').value) &&
        (!$('store').value || (catalog.builds[i].storefront || 'internal') === $('store').value) &&
        (title(i) + ' ' + labels(i).join(' ') + ' ' + (catalog.builds[i].depotId || ''))
          .toLowerCase()
          .includes($('q').value.toLowerCase()),
    );
    $('count').textContent = formatNumber(a.length) + ' build records';
    $('rows').innerHTML = a
      .map(
        (i) =>
          '<button class="row" id="b' +
          i +
          '" onclick="build(' +
          i +
          ')"><span class="grow">' +
          games[game(i)] +
          ' · ' +
          displayVersion(i) +
          (catalog.builds[i].source ? ' (old)' : '') +
          '<br><small>' +
          (catalog.builds[i].storefront || 'internal') +
          ' · ' +
          buildReference(i) +
          '</small></span>' +
          escapeHtml(firstRelease[i]?.[1]) +
          pill(countLabel(buildPackages(i).length, 'RPKG')) +
          '</button>',
      )
      .join('');
    if (a.length) build(a[0]);
    else $('detail').textContent = 'No matches';
  }

  for (let k of ['q', 'game', 'store']) $(k).oninput = fill;
  fill();
}

function build(i) {
  let b = catalog.builds[i];
  document.querySelector('#rows .active')?.classList.remove('active');
  $('b' + i).classList.add('active');
  $('detail').innerHTML =
    '<small>' +
    games[game(i)] +
    ' / ' +
    (b.storefront || 'internal') +
    '</small><h2>' +
    (b.serverVersion ? buildReference(i) : buildVersion(i)) +
    '</h2><p>' +
    (b.serverVersion ? '' : buildReference(i)) +
    (b.depotId ? ' · Depot ' + b.depotId : '') +
    '</p>' +
    releaseInfo(i) +
    (b.serverVersion ? '<p><a href="#repository?build=' + i + '&package=' + buildPackages(i)[0] + '">Browse repository ' + symbol('arrow_outward','↗') + '</a></p>' : '') +
    button('Explore build', 'go({b:' + i + ",t:'*'})", 'primary') +
    '<p></p><small>Packages · Select to explore</small><div class="scroll">' +
    buildPackages(i)
      .map(
        (n) =>
          '<div class="bar row"><button class="tiny" onclick="go({n:' +
          n +
          ",t:'*'})\">" +
          chunk(n).name +
          '</button>' +
          formatNumber(catalog.packages[n][1]) +
          '<span>' +
          button('A', "assign(" + n + ", 'A', " + i + ")", 'tiny') +
          ' ' +
          button('B', "assign(" + n + ", 'B', " + i + ")", 'tiny') +
          '</span></div>',
      )
      .join('') +
    '</div><p>Set A and B for <a href="#compare">package comparison ' + symbol('arrow_outward', '↗') + '</a></p><div id="pair"></div>';
  pair();
}

// Dynamic packages are selected by server, even when several share a client release.
const compareLabels = i => catalog.builds[i].serverVersion ? [buildReference(i)] : labels(i);

// Package comparison
function snapshot(id, buildId = buildIds.find((i) => buildPackages(i).includes(id))) {
  return { id, buildId, version: compareLabels(buildId)[0] };
}

function assign(id, side, buildId) {
  comparison[side] = snapshot(id, buildId);
  pair();
}

function pair() {
  $('pair').textContent = ['A', 'B'].map((side) => {
    const { id, buildId, version } = comparison[side];
    return [side, games[game(buildId)], version, chunk(id).name].join(' · ');
  }).join('   /   ');
}

function snapshotPanel(side) {
  return `<section class="box snapshot" aria-label="Snapshot ${side}">
    <strong>Snapshot ${side}</strong>
    <label>Game<select id="game${side}"></select></label>
    <label>Version<select id="version${side}"></select></label>
    <label class="archive">Archive<select id="archive${side}"></select></label>
    <div class="snapshot-source" id="source${side}"></div>
  </section>`;
}

// A build may represent several releases, and a release may span several depots.
function populateSnapshot(side, changed) {
  const current = comparison[side];
  const gameSelect = $('game' + side);
  const versionSelect = $('version' + side);
  const archiveSelect = $('archive' + side);
  const available = buildIds.filter((i) => buildPackages(i).length);

  if (!changed) {
    const options = Object.entries(games).filter(([key]) => available.some((i) => game(i) === key));
    gameSelect.innerHTML = optionList(options, game(current.buildId));
  }

  const builds = available.filter((i) => game(i) === gameSelect.value);
  if (changed !== 'version') {
    const versions = new Map();
    for (const i of builds) {
      compareLabels(i).forEach((label, j) => {
        const date = catalog.linked[i][j]?.[1];
        if (!versions.has(label) || date) versions.set(label, date || '');
      });
    }
    const sorted = [...versions].sort(([a, dateA], [b, dateB]) =>
      dateB.localeCompare(dateA) || b.localeCompare(a, undefined, { numeric: true }),
    );
    versionSelect.innerHTML = optionList(sorted.map(([v]) => [v, v]), current.version);
  }

  const choices = builds
    .filter((i) => compareLabels(i).includes(versionSelect.value))
    .flatMap((i) => buildPackages(i).map((id) => ({
      id, buildId: i, version: versionSelect.value, name: chunk(id).name,
      store: catalog.builds[i].storefront || 'Internal',
    })))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const sameArchive = (item) => item.name === chunk(current.id).name;
  const selected = choices.find((item) => item.id === current.id && item.buildId === current.buildId)
    || choices.find((item) => sameArchive(item) && item.store === current.store)
    || choices.find(sameArchive) || choices[0];

  const names = new Set();
  const duplicates = new Set();
  for (const { name } of choices) {
    if (names.has(name)) duplicates.add(name);
    names.add(name);
  }
  const options = choices.map(({ id, name, store, buildId }, index) => {
    const parts = [name, formatNumber(catalog.packages[id][1]) + ' resources'];
    if (duplicates.has(name)) parts.push(store, buildReference(buildId));
    return [index, parts.join(' · ')];
  });
  archiveSelect.innerHTML = optionList(options, choices.indexOf(selected));

  function selectArchive() {
    const item = choices[archiveSelect.selectedIndex];
    comparison[side] = item;
    $('source' + side).textContent = item.store + ' · ' + buildReference(item.buildId);
  }

  selectArchive();
  archiveSelect.onchange = () => {
    selectArchive();
    diff();
  };
  gameSelect.onchange = () => {
    populateSnapshot(side, 'game');
    diff();
  };
  versionSelect.onchange = () => {
    populateSnapshot(side, 'version');
    diff();
  };
}

function compare() {
  screen(
    'compare',
    'Compare resource differences between two archive snapshots.',
    '<div class="snapshots">' +
      snapshotPanel('A') +
      '<button class="swap" onclick="swap()" aria-label="Swap snapshots" title="Swap snapshots">' +
      symbol('swap_horiz', '⇄') + '</button>' +
      snapshotPanel('B') +
      '</div><div id="summary" class="tiles"></div><div class="tools">' +
      pick(
        'mode',
        [
          ['add', 'Only in B'],
          ['lost', 'Only in A'],
          ['same', 'Shared'],
          ['del', 'Deletion table of B'],
        ],
        'add',
        'Difference',
      ) +
      typePick('*') +
      '<input id="q" placeholder="Filter by hash or path…" aria-label="Filter differences">' +
      button('Apply', 'diff()', 'primary') +
      '</div>' +
      panel(),
  );

  populateSnapshot('A');
  populateSnapshot('B');
  for (let k of ['mode', 'type']) $(k).onchange = diff;
  $('q').onkeydown = (e) => {
    if (e.key === 'Enter') diff();
  };
  diff();
}

function swap() {
  [comparison.A, comparison.B] = [comparison.B, comparison.A];
  populateSnapshot('A');
  populateSnapshot('B');
  diff();
}

function diff() {
  const compareA = comparison.A.id;
  const compareB = comparison.B.id;
  const mode = $('mode').value;

  $('summary').innerHTML =
    tile('A · Resources', formatNumber(catalog.packages[compareA][1])) +
    tile('B · Resources', formatNumber(catalog.packages[compareB][1])) +
    tile('B · Explicit deletions', formatNumber(catalog.packages[compareB][2]));

  if (mode === 'del') $('type').value = 'DEL';
  else if ($('type').value === 'DEL') $('type').value = '*';
  const args = new URLSearchParams({ a: compareA, b: compareB, mode });
  if (mode !== 'del' && $('type').value !== '*') args.set('type', $('type').value);

  return requestPage(args, 0);
}

// Locations and elusive targets
function directory(isET) {
  let data = isET
    ? catalog.targets
    : Object.entries(catalog.locations).flatMap(([g, o]) =>
        Object.entries(o).map(([k, r]) => [g, k, r]),
      );

  screen(
    isET ? 'targets' : 'locations',
    isET
      ? 'Target IDs refer to the metadata array. Open a codename to search known paths. Matches are leads, not proof of mission ownership.'
      : 'Select a location to browse the associated base, patch and language archives. Shared packages can contain resources for several missions.',
    '<div class="tools">' +
      (isET ? '' : gamePick('h3')) +
      '<input id="q" placeholder="Search by name, codename or location…" aria-label="Search directory"><small id="count"></small></div><div id="cards" class="tiles"></div>',
  );

  function fill() {
    let html = '';
    let n = 0;
    data.forEach((r, i) => {
      if (
        (!isET && $('game').value && $('game').value !== r[0]) ||
        !JSON.stringify(r).toLowerCase().includes($('q').value.toLowerCase())
      )
        return;
      n++;
      let [key, code, name, loc] = r;
      let sub = '';
      let top = 'Target ID ' + key;
      if (!isET) {
        top = games[key] + ' / ' + code;
        loc = name.location.join(' · ');
        sub = [name.parent, name.depotId].filter(Boolean).join(' · ');
        code = name.codename;
        name = name.name;
      }
      html +=
        '<button class="tile" id="card' +
        i +
        '"><div class="bar"><small>' +
        escapeHtml(top) +
        '</small><em>' + symbol('arrow_outward', '↗') + '</em></div><h2>' +
        escapeHtml(name) +
        '</h2><p>' +
        escapeHtml(loc || '—') +
        '</p>' +
        pill(code || '—') +
        ' <small>' +
        escapeHtml(sub) +
        '</small></button>';
    });
    $('count').textContent = n + ' entries';
    $('cards').innerHTML = html || 'No matches';
    data.forEach((r, i) => {
      let el = $('card' + i);
      if (el)
        el.onclick = () =>
          go(
            isET
              ? r[1] && lower(r[1])
                ? { et: i, t: '*' }
                : { q: r[2], t: '*' }
              : { g: r[0], loc: r[1], t: '*' },
          );
    });
  }

  $('q').oninput = fill;
  if (!isET) $('game').onchange = fill;
  fill();
}

function places() {
  directory(false);
}

function targets() {
  directory(true);
}

// Statistics
function stats() {
  let a = types
    .filter((x) => x !== 'DEL')
    .sort((a, b) => catalog.stats[b][0] - catalog.stats[a][0]);
  let sum = (j) => a.reduce((n, t) => n + catalog.stats[t][j], 0);

  screen(
    'stats',
    'Path coverage for typed identifiers in the archive index. Deletions are counted separately.',
    '<div class="tiles">' +
      tile('Typed identifiers', formatNumber(sum(0))) +
      tile('Unknown paths', formatNumber(sum(0) - sum(1))) +
      tile('Build records', catalog.builds.length) +
      tile('Dynamic RPKGs', formatNumber(catalog.packages.length - (catalog.dynamicPackageStart ?? catalog.packages.length))) +
      tile('Dynamic resources', formatNumber(catalog.dynamicCount || 0)) +
      tile('Deletion hashes', formatNumber(catalog.stats.DEL[0])) +
      '</div><h2>Path coverage by type</h2><div class="tiles">' +
      a
        .map((t) => {
          let [total, k] = catalog.stats[t];
          let pct = (100 * k) / total;
          return (
            '<button class="tile" onclick="go({t:\'' +
            t +
            '\'})"><div class="bar">' +
            pill(t) +
            '<strong>' +
            pct.toFixed(2) +
            '%</strong></div><div class="meter"><div style="width:' +
            pct +
            '%"></div></div>' +
            formatNumber(k) +
            ' known · ' +
            formatNumber(total - k) +
            ' unknown</button>'
          );
        })
        .join('') +
      '</div>',
  );
}

// API examples
function api() {
  const options = [
    'resources',
    'repository/snapshots',
    'repository/entries',
    'repository/categories',
    'search',
    'tree',
    'compare',
    'versions',
    'builds',
    'locations',
    'targets',
    'packages',
    'chunks',
    'stats',
    'linked',
  ];

  screen(
    'api',
    'Live responses from the same SQLite database as Explorer.',
    '<div class="box pad"><div class="tools">' +
      pick(
        'endpoint',
        options.map((k) => [k, 'GET /api/' + k]),
        'resources',
        'Endpoint',
      ) +
      '<input id="key" aria-label="Resource hash or query string"><button class="primary" onclick="example()">Run request</button></div>' +
      '<p id="help"></p><a id="endpointUrl" target="_blank" rel="noopener"></a><pre id="response"></pre>' +
      '<button id="copyJson">' + symbol('content_copy', '⧉') + ' Copy JSON</button></div>',
  );

  function setup() {
    const k = $('endpoint').value;
    const samples = {
      'repository/snapshots': 'source=dynamic',
      'repository/entries': 'snapshot=0&limit=5',
      'repository/categories': 'snapshot=0',
      resources: '00004DB5952C2F4B.ASEB',
      search: 'game=h3&version=3.300.0&location=Dartmoor&type=TEMP&known=no&limit=5',
      tree: 'folder=assembly%3A%2F&type=TEMP&limit=10',
      compare: 'a=39&b=11&mode=add&limit=5',
    };
    $('key').hidden = !(k in samples);
    $('key').value = samples[k] || '';
    const help = {
      'repository/snapshots': 'Filter by game, archive, build or source (regular or dynamic).',
      'repository/entries': 'Supply a snapshot ID. Add q, category, field or image to filter.',
      'repository/categories': 'Supply a snapshot ID to list its categories and counts.',
      resources: 'Enter HASH.TYPE.',
      search: 'Repeat type, version or location to include several values. Use offset and limit for pages.',
      tree: 'Use a returned folder value to expand a branch. Omit folder for the root or use unknown for missing paths.',
      compare: 'Use package IDs a and b with mode add, lost, same or del.',
    };
    $('help').textContent = help[k] || 'This endpoint returns the complete catalog section.';
    example();
  }

  $('endpoint').onchange = setup;
  $('key').onkeydown = (e) => {
    if (e.key === 'Enter') example();
  };
  $('copyJson').onclick = () => copy($('response').textContent, $('copyJson'));
  setup();
}

async function example() {
  const out = $('response');
  const key = $('key').value.trim();
  const k = $('endpoint').value;
  const link = $('endpointUrl');
  let url = '/api/' + k;

  if (k === 'resources') {
    const [hash, type] = key.split('.');
    if (!/^[0-9a-f]{16}[.][a-z0-9]{3,4}$/i.test(key)) {
      out.textContent = 'Expected HASH.TYPE';
      return;
    }
    url += '/' + type + '/' + hash;
  } else if (key) url += '?' + new URLSearchParams(key);
  link.href = url;
  link.textContent = url;

  try {
    const res = await fetch(url);
    const value = await res.json();
    if (link.textContent === url) out.textContent = JSON.stringify(value, null, 2);
  } catch (e) {
    out.textContent = e.message;
  }
}

start();
