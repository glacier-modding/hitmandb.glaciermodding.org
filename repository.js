'use strict';

function repositoryStatistics(stats) {
  if (!stats || !Object.keys(stats).length) return '';

  const rows = Object.entries(games)
    .filter(([game]) => stats[game])
    .map(([game, title]) => {
      const { uniqueIds, revisions, snapshots } = stats[game];
      return `<tr>
        <th scope="row">${escapeHtml(title)}</th>
        <td>${formatNumber(uniqueIds)}</td>
        <td>${formatNumber(revisions)}</td>
        <td>${formatNumber(snapshots)}</td>
      </tr>`;
    });

  return `<details class="repoStats">
    <summary>Repository statistics by game</summary>
    <table aria-label="Repository statistics by game">
      <thead><tr><th>Game</th><th>Unique IDs</th><th>Revisions</th><th>Snapshots</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
    <p>Includes game and dynamic archives. Identical snapshots count once per game. IDs and revisions can appear in multiple games.</p>
  </details>`;
}

// One browser instance per route. Leaving the page cancels all outstanding work.
function repository(lifetime) {
  screen(
    'repository',
    'Browse entries, follow references and compare revisions across builds.',
    `<div id="app" class="repository">
${repositoryStatistics(catalog.repositoryStats)}
<div class="filters">
<label><small>Search</small><input id="q" type="search" placeholder="Search by name, GUID, property or GFXI hash…" aria-keyshortcuts="Control+k Meta+k /" autocomplete="off"></label>
<label><small>Source</small><select id="kind"><option value="static">Game archives</option><option value="dynamic">Dynamic REPO</option></select></label>
<label><small>Game</small><select id="game"></select></label>
<label><small id="versionLabel">Version</small><select id="ver"></select></label>
<label id="archiveField"><small>Archive</small><select id="arc"></select></label>
<label><small>Category</small><select id="cat"></select></label>
<label><small>Image availability</small><select id="availability" aria-label="Image availability"></select></label>
<label><small>Search in</small><select id="scope"><option value="all">All properties</option><option value="name">Name, GUID or category</option><option value="gfxi">GFXI hash</option></select></label>
<button id="reset"><svg class="actionGlyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v6h6M4 10a8 8 0 1 1 1 7"/></svg>Reset</button></div>
<div id="archiveLink"></div><div id="serverInfo" hidden style="margin:0 0 16px;line-height:1.7;overflow-wrap:anywhere"></div><div class="cols">
<section class="box"><div class="cap"><small id="count"></small>
<div id="exportControl">
  <button id="resultsExport" class="tiny" aria-expanded="false" aria-controls="exportMenu" disabled>
    ${symbol('download', '↓')}<span id="exportLabel">Export</span>${symbol('expand_more', '⌄')}
  </button>
  <div id="exportMenu" role="group" aria-label="Export filtered entries" hidden>
    <button class="tiny" data-format="json">${symbol('data_object', '{}')} JSON · Results</button>
    <button class="tiny" data-format="csv">${symbol('table_view', '▦')} CSV · Summary</button>
  </div>
</div><div class="flex"><button id="prev" class="tiny" aria-label="Previous page" title="Previous page (←)"><svg class="arrowIcon arrow-left" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg></button><span id="page"></span><button id="next" class="tiny" aria-label="Next page" title="Next page (→)"><svg class="arrowIcon arrow-right" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button></div></div><div id="rows"></div></section>
<section class="box" id="details"><div id="summary"></div><div id="tabs"></div><div id="body"></div></section>
</div>
<dialog id="preview" aria-labelledby="previewTitle">
  <div class="viewer">
    <div class="bar">
      <div><small id="previewSource"></small><h2 id="previewTitle"></h2></div>
      <button id="previewClose" aria-label="Close image preview" autofocus>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
          <path d="M4 4L14 14M14 4L4 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      </button>
    </div>
    <div id="previewStage"></div>
    <div class="bar">
      <strong id="previewProperty" aria-live="polite"></strong>
      <div class="flex" id="previewNav">
        <button id="previewPrev" aria-label="Previous image"><svg class="arrowIcon arrow-left" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg></button>
        <span id="previewCount"></span>
        <button id="previewNext" aria-label="Next image"><svg class="arrowIcon arrow-right" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button>
      </div>
    </div>
    <code id="previewPath"></code>
    <div class="bar">
      <a id="previewOriginal" target="_blank" rel="noopener noreferrer">Open original <svg class="arrowIcon arrow-out" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg></a>
      <button id="previewDownload"><svg class="actionGlyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>Download</button>
    </div>
    <div role="status" id="previewStatus"></div>
  </div>
</dialog>
</div>`,
  );
  const esc = escapeHtml;
  const decimalCache = new Map();
  const sourceById = new Map();
  const pretty = (x) => JSON.stringify(x, null, 2);
  const sort = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  const options = (id, items, value) => {
    $(id).innerHTML = optionList(items, value);
  };
  const snapshotKey = (s) => String(s.id);
  const range = (s) => [games[s.game], s.version, s.archive].join(' · ');
  const explorerArchive = (s) => `<a href="#explore?n=${s.package}&t=*">${esc(s.archive)} ↗</a>`;
  const tabs = ['Overview', 'JSON', 'References', 'History', 'Compare'];
  const fields = ['q', 'cat', 'scope', 'availability'];
  const validID = (value) => /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
  let sources,
    src,
    detail,
    revisionMap,
    refs,
    tab = tabs.includes(query.tab) ? query.tab : tabs[0];
  let initialLoad = true,
    offset = 0,
    listRequest,
    detailRequest,
    tabRequest,
    exportRequest,
    timer;
  let propertyLinks = new Map();
  const size = 50;
  const latest = (list) =>
    [...list].sort((a, b) => sort(b.version, a.version) || sort(b.archive, a.archive))[0];

  let restoring = null;

  let viewParams = {};
  const tabSettings = new Map();
  const tabScroll = new Map();

  function saveTabScroll(name) {
    const positions = {};
    for (const id of ['body', 'jsonText']) {
      const element = $(id);
      if (element) positions[id] = [element.scrollLeft, element.scrollTop];
    }
    const expanded = [
      ...$('body').querySelectorAll('.refGroup, .unresolved, .overviewProp details'),
    ].map((section) => ({ open: section.open, previous: section.dataset.previous }));
    tabScroll.set(name, { positions, expanded });
  }

  function restoreTabScroll(name) {
    const saved = tabScroll.get(name);
    if (!saved) return;
    $('body')
      .querySelectorAll('.refGroup, .unresolved, .overviewProp details')
      .forEach((section, i) => {
        const state = saved.expanded[i];
        if (!state) return;
        section.open = state.open;
        if (state.previous !== undefined) section.dataset.previous = state.previous;
      });
    for (const [id, [left, top]] of Object.entries(saved.positions)) {
      $(id)?.scrollTo({ left, top, behavior: 'instant' });
    }
  }

  function resetPanelScroll() {
    const panel = $('compareDialog')?.open ? $('compareSpace') : $('body');
    panel.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  }
  function jsonView(value) {
    const text = pretty(value);
    let last = 0,
      html = '';
    for (const match of text.matchAll(/"(?:\\.|[^"\\])*"/g)) {
      const end = match.index + match[0].length;
      const isKey = text[end] === ':';
      const content = match[0].slice(1, -1);
      html +=
        esc(text.slice(last, match.index)) +
        '<span class="' +
        (isKey ? 'key' : 'string') +
        '">&quot;' +
        (isKey ? esc(content) : referenceLink(content)) +
        '&quot;</span>';
      last = end;
    }
    return html + esc(text.slice(last));
  }

  function propertyValue(value, short) {
    if (short) return value.map(referenceLink).join(', ');
    if (value === '') return '&quot;&quot;';
    return typeof value === 'string' ? referenceLink(value) : esc(String(value));
  }
  function jsonTab(x) {
    $('body').innerHTML =
      '<div class="jsonPane"><div class="jsonTools">' +
      '<input id="jsonFind" type="search" placeholder="Find in JSON…" aria-label="Find in JSON">' +
      '<span id="jsonCount" role="status"></span>' +
      '<button class="tiny" id="findPrev" title="Previous match (Shift+Enter)" aria-label="Previous match"><svg class="arrowIcon arrow-up" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg></button>' +
      '<button class="tiny" id="findNext" title="Next match (Enter)" aria-label="Next match"><svg class="arrowIcon arrow-down" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v16m-7-7 7 7 7-7"/></svg></button>' +
      '</div><pre id="jsonText" tabindex="0">' +
      jsonView(x) +
      '</pre></div>';
    const box = $('jsonText'),
      input = $('jsonFind');
    const native = !!window.CSS?.highlights && !!window.Highlight;
    const original = native ? null : box.innerHTML;
    const count = $('jsonCount'),
      next = $('findNext'),
      prev = $('findPrev');
    let timer,
      nodes,
      pending = false;
    function textNodes() {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      const result = [];
      while (walker.nextNode()) result.push(walker.currentNode);
      return result;
    }
    let matches = [],
      pos = -1;
    function go(delta) {
      if (!matches.length) return;
      if (!native) matches[pos]?.classList.remove('currentMatch');
      pos = (pos + delta + matches.length) % matches.length;
      const active = matches[pos];
      if (native) CSS.highlights.set('json-active', new Highlight(active));
      else active.classList.add('currentMatch');
      box.scrollTop +=
        active.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
      viewParams.match = pos > 0 ? String(pos + 1) : '';
      syncLink();
      count.textContent = pos + 1 + ' / ' + matches.length;
    }
    function search(delta = 1) {
      clearTimeout(timer);
      pending = false;
      if (!box.isConnected || lifetime.aborted) return;
      const q = input.value;
      if (native) {
        CSS.highlights.delete('json-active');
        CSS.highlights.delete('json-hits');
      } else if (matches.length) box.innerHTML = original;
      matches = [];
      pos = -1;
      if (q) {
        const pattern = new RegExp(q.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'gi');
        const hits = native ? new Highlight() : null;
        if (!nodes || !native) nodes = textNodes();
        for (const node of nodes) {
          const text = node.nodeValue;
          if (native) {
            for (const hit of text.matchAll(pattern)) {
              const range = new Range();
              range.setStart(node, hit.index);
              range.setEnd(node, hit.index + hit[0].length);
              matches.push(range);
              hits.add(range);
            }
            continue;
          }
          if (text.search(pattern) < 0) continue;
          let start = 0;
          const fragment = document.createDocumentFragment();
          for (const hit of text.matchAll(pattern)) {
            const mark = document.createElement('mark');
            mark.textContent = hit[0];
            matches.push(mark);
            fragment.append(text.slice(start, hit.index), mark);
            start = hit.index + hit[0].length;
          }
          if (start) {
            fragment.append(text.slice(start));
            node.replaceWith(fragment);
          }
        }
        if (native) CSS.highlights.set('json-hits', hits);
      }
      $('findNext').disabled = $('findPrev').disabled = !matches.length;
      count.textContent = q ? 'No matches' : '';
      const match = Number(restoring?.get('match'));
      if (Number.isInteger(match) && match > 1 && match <= matches.length) pos = match - 2;
      if (delta < 0) pos = 0;
      go(delta);
    }
    input.oninput = () => {
      clearTimeout(timer);
      box.scrollTo({ left: 0, top: 0, behavior: 'instant' });
      viewParams.jsonQuery = input.value;
      viewParams.match = '';
      syncLink();
      if (!input.value) return search();
      pending = true;
      count.textContent = '…';
      next.disabled = prev.disabled = false;
      timer = setTimeout(search, 140);
    };
    function navigate(delta) {
      if (pending) search(delta);
      else go(delta);
    }
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        navigate(e.shiftKey ? -1 : 1);
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        input.value = '';
        input.oninput();
      }
    };
    $('findNext').onclick = () => navigate(1);
    $('findPrev').onclick = () => navigate(-1);
    $('findNext').disabled = $('findPrev').disabled = true;
    if (restoring?.get('jsonQuery')) {
      input.value = viewParams.jsonQuery = restoring.get('jsonQuery');
      search();
    }
  }

  function csvCell(value) {
    let text = String(value ?? '');
    if (/^\s*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }
  function propertyTools(placeholder) {
    return `<div class="propertyTools">
    <input id="propertyFind" type="search" aria-label="${placeholder}" placeholder="${placeholder}">
    <small id="propertyCount" role="status"></small>
  </div>`;
  }

  function bindPropertySearch(selector, values, updateReset) {
    const input = $('propertyFind');
    if (!input.value && restoring) input.value = restoring.get('propertyQuery') || '';
    restoring.delete('propertyQuery');
    const count = $('propertyCount');
    const rows = [...document.querySelectorAll(selector)];
    const index = values.map((value) => value.toLowerCase());

    input.oninput = () => {
      const query = input.value.trim().toLowerCase();
      let matches = 0;
      rows.forEach((row, i) => {
        const visible = index[i].includes(query);
        if (row.hidden === visible) row.hidden = !visible;
        if (visible) matches++;
      });
      count.textContent =
        (query ? matches + ' of ' : '') +
        rows.length +
        (rows.length === 1 ? ' property' : ' properties');
      resetPanelScroll();
      emptyMessage(
        updateReset ? $('diff') : $('body'),
        query && !matches
          ? updateReset && $('changesOnly').checked
            ? 'No matching changes. Clear search or turn off Changes only.'
            : 'No matching properties. Try another name or value.'
          : '',
      );
      viewParams.propertyQuery = input.value;
      syncLink();
      if (updateReset) updateReset();
    };
    input.onkeydown = (event) => {
      if (event.key !== 'Escape' || !input.value) return;
      event.preventDefault();
      input.value = '';
      input.oninput();
    };
    input.oninput();
  }
  function jsonPathPart(name, parent = '') {
    if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) return (parent ? parent + '.' : '') + name;
    return parent + '[' + JSON.stringify(name) + ']';
  }

  const copyIcons = {
    value: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 5V3H4v13h1"/>',
    path: '<rect x="3" y="4" width="7" height="6" rx="1"/><rect x="15" y="4" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><path d="M10 7h5m-3 0v11h3"/>',
    done: '<path d="m4 12 5 5L20 6"/>',
  };

  function copyIcon(kind, label, attributes, description) {
    const path = kind === 'path';
    const title = description || (path ? 'Copy JSON path' : 'Copy value');
    return `<button type="button" class="tiny iconCopy ${path ? 'copyPath' : 'copyValue'}"
    title="${title}" aria-label="${description || title + ' for ' + esc(label)}" ${attributes}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <g>${copyIcons[kind]}</g><g class="doneIcon">${copyIcons.done}</g>
    </svg></button>`;
  }

  function pathButton(path) {
    return copyIcon('path', path, `data-copy="${esc(path)}"`);
  }

  async function copyWithFeedback(button, value) {
    const success = await copy(typeof value === 'string' ? value : pretty(value));
    if (!success || !button.isConnected) return;
    clearTimeout(button.copyTimer);
    button.classList.add('copied');
    button.copyTimer = setTimeout(() => button.classList.remove('copied'), 1300);
  }

  function emptyMessage(host, message) {
    let note = host.querySelector(':scope > .emptyNote');
    if (!note && message) {
      note = document.createElement('p');
      note.className = 'emptyNote';
      note.setAttribute('role', 'status');
      host.append(note);
    }
    if (note) {
      note.hidden = !message;
      note.textContent = message || '';
    }
  }
  function archiveChanges(revisions) {
    const groups = new Map(),
      states = new Map();
    for (const s of sources) {
      const stream = JSON.stringify([s.game, !!s.dynamic, s.archive]);
      if (!groups.has(stream)) groups.set(stream, new Map());
      const series = groups.get(stream);
      const stamp = JSON.stringify([s.date, s.version]);
      if (!series.has(stamp)) series.set(stamp, []);
      series.get(stamp).push(s);
    }
    for (const series of groups.values()) {
      const ordered = [...series.values()].sort(
        ([a], [b]) => a.date.localeCompare(b.date) || sort(a.version, b.version),
      );
      let previous;
      for (const batch of ordered) {
        const values = new Set(batch.map((s) => revisions[s.content]));
        for (const s of batch) {
          const current = revisions[s.content];
          if (current === undefined) {
            if (previous?.size === 1 && !previous.has(undefined) && values.size === 1)
              states.set(s, 'Removed from archive');
          } else if (
            !previous ||
            previous.size !== 1 ||
            values.size !== 1 ||
            (!s.date && !s.dynamic && s.game !== 'alphaJuly2015')
          ) {
            states.set(s, 'Observed');
          } else {
            states.set(
              s,
              previous.has(undefined) ? 'Added' : previous.has(current) ? 'Unchanged' : 'Modified',
            );
          }
        }
        previous = values;
      }
    }
    return states;
  }
  function entryActions() {
    const actions = [
      ['copyid', 'Copy ID', copyIcons.value],
      [
        'copylink',
        'Copy entry link',
        '<path d="M10 14l4-4M8 11l-3 3a4 4 0 005 6l4-4M16 13l3-3a4 4 0 00-5-6l-4 4"/>',
      ],
      [
        'copyjson',
        'Copy JSON',
        '<path d="M9 3H7q-2 0-2 3v3q0 3-3 3 3 0 3 3v3q0 3 2 3h2M15 3h2q2 0 2 3v3q0 3 3 3-3 0-3 3v3q0 3-2 3h-2"/>',
      ],
      ['save', 'Download JSON', '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>'],
    ];
    return actions
      .map(
        ([id, label, icon]) =>
          `<button type="button" class="tiny entryAction" id="${id}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>${label}</button>`,
      )
      .join('');
  }
  function overview(x) {
    const first = [
      'CommonName',
      'Name',
      'Category',
      'ItemSize',
      'Perks',
      'ActorConfiguration',
      'Outfit',
      'Name_LOC',
      'Description',
      'Image',
      'Title',
      'TokenID',
    ];
    const keys = [...new Set([...first, ...Object.keys(x)])].filter(
      (k) => Object.hasOwn(x, k) && k !== 'ID_',
    );
    overviewTree(x, keys);
  }
  function overviewTree(entry, keys) {
    const nodes = [];
    function row(value, name, path, nested = false) {
      const group = value !== null && typeof value === 'object';
      const node = {
        value,
        children: [],
        text: [name, path, group ? '' : String(value), resourceKeywords(value)]
          .join('\n')
          .toLowerCase(),
      };
      const index = nodes.push(node) - 1;
      const copyValue = copyIcon('value', path, `data-value-index="${index}"`);
      const button = nested
        ? `<span class="nestedActions">${pathButton(path)}${copyValue}</span>`
        : copyValue;
      if (!group) {
        return `<div class="prop overviewProp"><span>${esc(name)}</span><div><code>${propertyValue(value, false)}</code>${propertyResource(value)}</div>${button}</div>`;
      }

      const array = Array.isArray(value);
      const fields = Object.keys(value);
      const unit = array
        ? fields.length === 1
          ? 'item'
          : 'items'
        : fields.length === 1
          ? 'property'
          : 'properties';
      const children = fields
        .map((k) => {
          node.children.push(nodes.length);
          const label = array ? '[' + k + ']' : k;
          return row(value[k], label, array ? path + label : jsonPathPart(k, path), true);
        })
        .join('');
      return `<div class="overviewProp treeGroup"><details>
      <summary>${esc(name)} <small>${fields.length} ${unit}</small></summary>
      <div class="treeChildren">${children || '<small>Empty</small>'}</div>
    </details>${button}</div>`;
    }

    const roots = [];
    const tree = keys
      .map((k) => {
        roots.push(nodes.length);
        return row(entry[k], k, jsonPathPart(k));
      })
      .join('');
    $('body').innerHTML =
      mappingPanel() +
      `<div class="overviewTools">
      <div class="propertyTools">
        <input id="propertyFind" type="search" placeholder="Search by property name or value…" aria-label="Search properties">
      </div>
      <div class="treeActions">
        <small id="propertyCount" role="status"></small>
        <button class="tiny" id="expandAll" aria-controls="overviewTree"><svg class="actionGlyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8l5-5 5 5M7 16l5 5 5-5"/></svg>Expand all</button>
        <button class="tiny" id="collapseAll" aria-controls="overviewTree"><svg class="actionGlyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3l5 5 5-5M7 21l5-5 5 5"/></svg>Collapse all</button>
      </div>
    </div>` +
      '<div id="overviewTree">' +
      tree +
      '</div>';
    const host = $('overviewTree');
    host.querySelectorAll('.overviewProp').forEach((element, i) => {
      nodes[i].element = element;
      if (element.firstElementChild.tagName === 'DETAILS')
        nodes[i].group = element.firstElementChild;
    });
    host.onclick = (event) => {
      const button = event.target.closest('[data-value-index]');
      if (!button) return;
      const value = nodes[button.dataset.valueIndex].value;
      copyWithFeedback(button, value);
    };

    const branches = nodes.filter((node) => node.group);
    const expand = $('expandAll'),
      collapse = $('collapseAll');
    expand.hidden = collapse.hidden = !branches.length;

    function updateButtons() {
      expand.disabled = !branches.some((node) => !node.element.hidden && !node.group.open);
      collapse.disabled = !branches.some((node) => !node.element.hidden && node.group.open);
    }

    function setBranches(open) {
      for (const node of branches) {
        if (!node.element.hidden) node.group.open = open;
      }
      updateButtons();
    }

    expand.onclick = () => setBranches(true);
    collapse.onclick = () => setBranches(false);
    new MutationObserver(updateButtons).observe(host, {
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    });

    const input = $('propertyFind');
    input.value = restoring?.get('propertyQuery') || '';
    let searching = false;
    input.oninput = () => {
      const query = input.value.trim().toLowerCase();
      let matches = 0;
      function visit(i, parentMatched = false) {
        const node = nodes[i];
        const direct = !!query && node.text.includes(query);
        let descendant = false;
        for (const child of node.children) {
          if (visit(child, parentMatched || direct)) descendant = true;
        }
        if (direct) matches++;
        node.element.hidden = !!query && !(direct || descendant || parentMatched);
        if (node.group) {
          if (query && !searching) node.group.dataset.previous = String(node.group.open);
          if (query) node.group.open = direct || descendant;
          else if (searching) node.group.open = node.group.dataset.previous === 'true';
        }
        return direct || descendant;
      }
      for (const root of roots) visit(root);
      searching = !!query;
      updateButtons();
      const total = query ? nodes.length : roots.length;
      $('propertyCount').textContent =
        (query ? matches + ' of ' : '') + total + (total === 1 ? ' property' : ' properties');
      emptyMessage(
        host,
        query && !matches ? 'No matching properties. Try another name or value.' : '',
      );
      resetPanelScroll();
      viewParams.propertyQuery = input.value;
      syncLink();
    };
    input.onkeydown = (event) => {
      if (event.key !== 'Escape' || !input.value) return;
      event.preventDefault();
      input.value = '';
      input.oninput();
    };
    input.oninput();
  }
  const sourceName = (s) => (s.dynamic ? 'Dynamic REPO' : 'Game archives');
  const gameOrder = Object.keys(games);
  const snapshotFields = [
    ['Source', sourceName],
    ['Game', (s) => games[s.game]],
    ['Version', (s) => s.version],
    ['Archive', (s) => s.archive],
  ];

  function snapshotControls(fields, prefix = '') {
    return (
      '<div class="snapshotControls">' +
      fields
        .map(
          ([name]) =>
            '<label id="field' +
            prefix +
            name +
            '"><small>' +
            name +
            '</small><select id="pick' +
            prefix +
            name +
            '"></select></label>',
        )
        .join('') +
      '</div>'
    );
  }

  function historyView(entry) {
    const revisions = revisionMap;
    const changes = tab === 'History' ? archiveChanges(revisions) : null;
    const hits = sources.filter((s) =>
      changes ? changes.has(s) : revisions[s.content] !== undefined,
    );
    const revision = (s) =>
      revisions[s.content] === undefined
        ? 'Absent'
        : revisions[s.content] === detail.revision
          ? 'Same'
          : 'Changed';
    if (tab === 'Compare') {
      compareSnapshots(
        entry,
        hits.filter((s) => s !== src),
        revisions,
      );
      return;
    }

    const fields = [...snapshotFields, ['Revision', revision], ['Change', (s) => changes.get(s)]];
    const plurals = ['sources', 'games', 'versions', 'archives', 'revisions', 'changes'];
    $('body').innerHTML =
      '<div class="historyTools"><div class="bar"><small aria-live="polite" id="historyTotal"></small>' +
      '<button class="tiny" id="historyReset" disabled><svg class="actionGlyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v6h6M4 10a8 8 0 1 1 1 7"/></svg>Reset</button></div>' +
      '<div class="historySearch"><input type="search" id="historyFind" placeholder="Search version, archive, date or manifest ID…" aria-label="Search history"></div>' +
      snapshotControls([...fields, ['Sort']]) +
      '</div><p class="historyHint">Same and Changed compare with the selected entry. Changes track consecutive snapshots of the same game, source and archive. Removal applies only to that archive.</p><div id="historyResults"></div>';
    options(
      'pickSort',
      [
        ['new', 'Newest first'],
        ['old', 'Oldest first'],
      ],
      'new',
    );
    $('fieldSort').hidden = hits.length < 2;
    const search = $('historyFind');
    search.value = restoring?.get('historyQuery') || '';
    const index = new Map(
      hits.map((s) => [
        s,
        [
          range(s),
          sourceName(s),
          s.date,
          s.ref,
          s.build,
          s.revision,
          revision(s),
          changes.get(s),
          ...(s.clients || []),
        ]
          .join(' ')
          .toLowerCase(),
      ]),
    );
    const choices = {};
    if (restoring) {
      for (const [name, value] of fields) {
        const v = restoring.get('history' + name);
        if (
          v &&
          hits.some(
            (s) => value(s) === v && fields.every(([k, fn]) => !choices[k] || fn(s) === choices[k]),
          )
        )
          choices[name] = v;
      }
      if (restoring.get('order') === 'old') $('pickSort').value = 'old';
    }
    const matches = (s, skip) =>
      fields.every(
        ([name, value]) => name === skip || !choices[name] || choices[name] === value(s),
      );

    function render() {
      fields.forEach(([name, value], i) => {
        const available = [...new Set(hits.filter((s) => matches(s, name)).map(value))];
        if (name === 'Archive') available.sort(sort);
        $('field' + name).hidden = available.length < 2 && !choices[name];
        options(
          'pick' + name,
          [['', 'All ' + plurals[i]], ...available.map((v) => [v, v])],
          choices[name] || '',
        );
      });
      const oldest = $('pickSort').value === 'old';
      viewParams = { order: oldest ? 'old' : '' };
      for (const [name, v] of Object.entries(choices)) viewParams['history' + name] = v;
      const result = hits.filter((s) => matches(s));
      result.sort((a, b) => {
        const order = gameOrder.indexOf(a.game) - gameOrder.indexOf(b.game);
        if (order) return oldest ? order : -order;
        if (!!a.date !== !!b.date) return a.date ? -1 : 1;
        const delta =
          a.date.localeCompare(b.date) || sort(a.version, b.version) || sort(a.archive, b.archive);
        return oldest ? delta : -delta;
      });
      $('historyResults').innerHTML = result
        .map((s) => {
          const note = s.dynamic ? sourceName(s) : [s.date, s.ref].filter(Boolean).join(' · ');
          const absent = revisions[s.content] === undefined;
          const action = absent ? 'disabled' : 'data-src="' + sources.indexOf(s) + '"';
          return (
            '<button class="row ' +
            (s === src ? 'active' : '') +
            '" ' +
            action +
            '>' +
            '<span class="entry"><b>' +
            esc(range(s)) +
            '</b><span class="guid">' +
            esc(note) +
            '</span><span class="historyChange">' +
            esc(changes.get(s)) +
            '</span></span>' +
            '<span class="pill">' +
            revision(s) +
            '</span></button>'
          );
        })
        .join('');
      const buttons = [...$('historyResults').children];
      const occurrences = hits.filter((s) => revisions[s.content] !== undefined).length;
      search.oninput = () => {
        const query = search.value.trim().toLowerCase();
        const distinct = new Set();
        let total = 0,
          absent = 0;
        result.forEach((snapshot, i) => {
          const visible = index.get(snapshot).includes(query);
          if (buttons[i].hidden === visible) buttons[i].hidden = !visible;
          if (visible && revisions[snapshot.content] === undefined) absent++;
          else if (visible) {
            total++;
            distinct.add(revisions[snapshot.content]);
          }
        });
        $('historyTotal').textContent =
          distinct.size +
          ' distinct revision' +
          (distinct.size === 1 ? '' : 's') +
          ' · ' +
          (total === occurrences ? '' : total + ' of ') +
          occurrences +
          ' occurrence' +
          (occurrences === 1 ? '' : 's') +
          (absent ? ' · ' + absent + ' archive removal' + (absent === 1 ? '' : 's') : '');
        emptyMessage(
          $('historyResults'),
          total + absent ? '' : 'No matching snapshots. Reset the filters to see the full history.',
        );
        $('historyReset').disabled =
          !search.value && !oldest && !Object.values(choices).some(Boolean);
        resetPanelScroll();
        viewParams.historyQuery = search.value;
        syncLink();
      };
      search.oninput();
    }

    search.onkeydown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      search.value = '';
      search.oninput();
    };

    for (const [name] of fields) {
      $('pick' + name).onchange = () => {
        choices[name] = $('pick' + name).value;
        render();
      };
    }
    $('pickSort').onchange = render;
    $('historyReset').onclick = () => {
      for (const [name] of fields) choices[name] = '';
      search.value = '';
      $('pickSort').value = 'new';
      render();
    };
    render();
  }

  function compareSnapshots(entry, alternatives, revisions) {
    if (!alternatives.length) {
      $('body').textContent = 'This entry occurs in only one snapshot.';
      return;
    }
    const changed = (s) => revisions[s.content] !== detail.revision;
    const timeline = alternatives.filter(
      (s) => s.game === src.game && !!s.dynamic === !!src.dynamic,
    );
    const chronological = (a, b) =>
      a.date.localeCompare(b.date) || sort(a.version, b.version) || sort(a.archive, b.archive);
    const older = timeline
      .filter((s) => chronological(s, src) < 0)
      .sort((a, b) => chronological(b, a));
    const initial =
      older.find(changed) ||
      timeline.find(changed) ||
      alternatives.find(changed) ||
      older[0] ||
      timeline[0] ||
      alternatives[0];
    const defaults = [initial, src];
    let pair = defaults.slice();
    const fields = snapshotFields.map(([name, value]) =>
      name === 'Version' ? [name, (s) => String(s.build)] : [name, value],
    );
    $('body').innerHTML = `
    <div id="comparePanel">
      <div class="bar">
        <small>Compare snapshots</small>

      </div>
      <div id="pairOptions">
        <fieldset><legend>Before</legend>${snapshotControls(fields, 'Before')}</fieldset>
        <button class="tiny" id="swapCompare" aria-label="Swap Before and After" title="Swap Before and After">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M2 5h12l-3-3M14 11H2l3 3"/>
          </svg>
        </button>
        <fieldset id="afterOptions"><legend>After</legend>${snapshotControls(fields, 'After')}</fieldset>
      </div>
      <div class="compareTools">
      <div class="bar compareActions">
        <label class="changesToggle">
          <input id="changesOnly" type="checkbox" checked> Changes only
        </label>
        <button class="tiny" id="compareReset" disabled><svg class="actionGlyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v6h6M4 10a8 8 0 1 1 1 7"/></svg>Reset</button>
        <button class="tiny" id="expandCompare" aria-haspopup="dialog"><svg class="actionGlyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6"/></svg>Expand</button>
      </div>
      ${propertyTools('Search by property path or value…')}
      </div>
      <div id="diff"></div>
    </div>
    <dialog id="compareDialog" aria-labelledby="compareTitle">
      <div class="compareWindow">
        <div class="bar">
          <h2 id="compareTitle">${esc(detail.name)}</h2>
          <button class="tiny" id="closeCompare" autofocus><svg class="actionGlyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>Close</button>
        </div>
        <div id="compareSpace"></div>
      </div>
    </dialog>`;
    const dialog = $('compareDialog');
    const panel = $('comparePanel');
    const expand = $('expandCompare');
    let savedScroll = 0;
    const all = sources.filter((s) => revisions[s.content] !== undefined);
    if (restoring) {
      pair = ['before', 'after'].map(
        (side, i) => all.find((s) => snapshotKey(s) === restoring.get(side)) || defaults[i],
      );
      $('changesOnly').checked = restoring.get('changes') !== 'all';
    }
    expand.onclick = () => {
      savedScroll = $('body').scrollTop;
      expand.hidden = true;
      $('compareSpace').append(panel);
      dialog.showModal();
      $('compareSpace').scrollTop = 0;
    };
    $('closeCompare').onclick = () => dialog.close();
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.close();
    };
    dialog.onclose = () => {
      if (!dialog.isConnected) return;
      dialog.before(panel);
      expand.hidden = false;
      expand.focus({ preventScroll: true });
      $('body').scrollTop = savedScroll;
    };
    if (!restoring) $('changesOnly').checked = true;

    function selectors(prefix, candidates, current, update) {
      for (const [name, value] of fields) {
        const id = 'pick' + prefix + name;
        const unique = new Map(candidates.map((s) => [value(s), s]));
        const labels = [...unique].map(([k, s]) => {
          if (name !== 'Version') return [k, k];
          const duplicate = [...unique.values()].some(
            (other) => other !== s && other.version === s.version,
          );
          return [k, s.version + (duplicate ? ' · ' + s.ref : '')];
        });
        options(id, labels, value(current));
        $('field' + prefix + name).hidden = unique.size < 2;
        const pool = candidates;
        $(id).onchange = () => {
          const subset = pool.filter((s) => value(s) === $(id).value);
          update(
            subset.find((s) => s.game === current.game && s.archive === current.archive) ||
              subset.find((s) => s.game === current.game) ||
              subset[0],
          );
          render();
        };
        candidates = pool.filter((s) => value(s) === value(current));
      }
    }

    function render() {
      selectors('Before', all, pair[0], (s) => (pair[0] = s));
      selectors('After', all, pair[1], (s) => (pair[1] = s));
      renderDiff();
    }

    let diffRequest = 0;
    async function renderDiff() {
      const only = $('changesOnly').checked;
      const [before, after] = pair;
      viewParams = {
        before: snapshotKey(before),
        after: snapshotKey(after),
        changes: only ? '' : 'all',
      };

      viewParams.propertyQuery = $('propertyFind').value || restoring.get('propertyQuery') || '';
      const serial = ++diffRequest;
      const host = $('diff');
      host.textContent = 'Comparing…';
      syncLink();
      const data = await fetchDiff(before, after, host);
      if (!data || serial !== diffRequest || !host.isConnected) return;
      propertyLinks = data.links;
      const values = [];
      $('diff').innerHTML = compareProperties(
        data.before.entry,
        data.after.entry,
        only,
        before,
        after,
        values,
      );
      bindPropertySearch('#diff .diffRow', values, () => {
        $('compareReset').disabled = only && !$('propertyFind').value;
      });
      if (serial === 1) restoreTabScroll('Compare');
    }

    $('swapCompare').onclick = () => {
      pair.reverse();
      render();
    };
    $('changesOnly').onchange = renderDiff;
    $('compareReset').onclick = () => {
      $('propertyFind').value = '';
      if ($('changesOnly').checked) return $('propertyFind').oninput();
      $('changesOnly').checked = true;
      renderDiff();
    };
    render();
  }

  function snapshotHeader(title, snapshot) {
    const ref = snapshot.dynamic ? '' : ' · ' + snapshot.ref;
    return (
      '<div><small>' +
      title +
      '</small><strong>' +
      esc(games[snapshot.game]) +
      '</strong>' +
      '<span>' +
      esc(snapshot.version) +
      '</span><span class="guid">' +
      explorerArchive(snapshot) +
      esc(ref) +
      '</span></div>'
    );
  }

  function compareProperties(previous, current, only, beforeSource, afterSource, values = []) {
    let changes = 0;
    const lines = [];

    function cell(value, side, equal, path) {
      const missing = value === undefined;
      const style = missing ? 'absent' : equal ? 'same' : side === 'Before' ? 'minus' : 'plus';
      const sign = style === 'minus' ? '− ' : style === 'plus' ? '+ ' : '';
      const text = missing ? 'Absent' : sign + JSON.stringify(value, null, 2);
      const button = missing
        ? ''
        : copyIcon('value', side + ' ' + path, `data-json-value="${esc(JSON.stringify(value))}"`);
      return (
        '<div class="diffValue ' +
        style +
        '"><small>' +
        side +
        '</small><code>' +
        esc(text) +
        propertyResource(value) +
        '</code>' +
        button +
        '</div>'
      );
    }

    function walk(a, b, path) {
      const equal = JSON.stringify(a) === JSON.stringify(b);
      if (equal && only) return;
      if (
        (Array.isArray(a) && b === undefined && a.length) ||
        (Array.isArray(b) && a === undefined && b.length)
      ) {
        const array = a ?? b;
        array.forEach((_, i) => walk(a?.[i], b?.[i], path + '[' + i + ']'));
        return;
      }
      if (
        a &&
        b &&
        typeof a === 'object' &&
        typeof b === 'object' &&
        Array.isArray(a) === Array.isArray(b) &&
        (!equal || !path || Object.keys(a).length)
      ) {
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
          const name = Array.isArray(a) ? path + '[' + k + ']' : jsonPathPart(k, path);
          walk(
            Object.hasOwn(a, k) ? a[k] : undefined,
            Object.hasOwn(b, k) ? b[k] : undefined,
            name,
          );
        }
        return;
      }
      if (!equal) changes++;
      values.push(
        [path, JSON.stringify(a), JSON.stringify(b), resourceKeywords(a), resourceKeywords(b)].join(
          '\n',
        ),
      );
      lines.push(
        '<section class="diffRow"><div class="diffKey">' +
          esc(path) +
          pathButton(path) +
          '</div>' +
          cell(a, 'Before', equal, path) +
          cell(b, 'After', equal, path) +
          '</section>',
      );
    }
    walk(previous, current, '');
    const summary = changes
      ? changes + ' change' + (changes === 1 ? '' : 's')
      : 'Identical entry in both snapshots.';
    const headers =
      beforeSource && afterSource
        ? '<div class="diffHeader">' +
          snapshotHeader('Before', beforeSource) +
          snapshotHeader('After', afterSource) +
          '</div>'
        : '';
    return (
      '<div class="diffSummary" aria-live="polite">' + summary + '</div>' + headers + lines.join('')
    );
  }

  function request(previous) {
    previous?.abort();
    const controller = new AbortController();
    lifetime.addEventListener('abort', () => controller.abort(), {
      once: true,
      signal: controller.signal,
    });
    return controller;
  }

  async function api(path, args = {}, signal = lifetime) {
    const response = await fetch('/api/repository/' + path + '?' + new URLSearchParams(args), {
      signal,
    });
    if (!response.ok)
      throw new Error(
        response.status === 404
          ? 'Entry or repository API unavailable. Check the selected snapshot and HashSearch version.'
          : 'Request failed (' + response.status + ').',
      );
    return response.json();
  }

  function error(host, e) {
    if (lifetime.aborted || e.name === 'AbortError' || !host) return;
    host.innerHTML = '<p class="emptyNote" role="alert">' + esc(e.message) + '</p>';
  }

  function syncLink() {
    if (lifetime.aborted || !src || !detail) return;
    tabSettings.set(tab, { ...viewParams });
    const args = new URLSearchParams({ snapshot: src.id, id: detail.id, tab });
    if (offset) args.set('offset', offset);
    for (const k of fields) if ($(k).value && $(k).value !== 'all') args.set(k, $(k).value);
    for (const [k, value] of Object.entries(viewParams)) if (value) args.set(k, value);
    history.replaceState(null, '', '#repository?' + args);
  }

  function entryLink(id) {
    return '#repository?' + new URLSearchParams({ snapshot: src.id, id, q: id, scope: 'name' });
  }

  function referenceLink(value) {
    return validID(value) && refs?.outgoing.some((x) => x.id === value.toLowerCase())
      ? '<a href="' + entryLink(value) + '">' + esc(value) + '</a>'
      : esc(value);
  }

  function selectSource(source, initial = false) {
    src = source;
    const sameKind = sources.filter((s) => s.dynamic === src.dynamic);
    const sameGame = sameKind.filter((s) => s.game === src.game);
    const versions = [...new Map(sameGame.map((s) => [s.build, s])).values()].sort((a, b) =>
      sort(b.version, a.version),
    );
    const archives = sameGame
      .filter((s) => s.build === src.build)
      .sort((a, b) => sort(a.archive, b.archive));
    $('kind').value = src.dynamic ? 'dynamic' : 'static';
    options(
      'game',
      Object.entries(games).filter(([key]) => sameKind.some((s) => s.game === key)),
      src.game,
    );
    $('versionLabel').textContent = src.dynamic ? 'Server version' : 'Version';
    options(
      'ver',
      versions.map((s) => [
        s.build,
        src.dynamic
          ? s.version.slice(7)
          : [
              s.version,
              catalog.builds[s.build].storefront
                ?.replace('epicGames', 'Epic Games')
                .replace('steam', 'Steam'),
              s.ref,
            ]
              .filter(Boolean)
              .join(' · '),
      ]),
      src.build,
    );
    options(
      'arc',
      archives.map((s) => [s.id, s.archive]),
      src.id,
    );
    $('archiveField').hidden = archives.length === 1;
    $('archiveLink').innerHTML =
      explorerArchive(src) +
      '<small>' +
      esc(src.dynamic ? src.clients.join(', ') || 'Game version unassigned' : src.ref) +
      '</small>';
    loadList(initial ? Number(query.offset) || 0 : 0, initial ? query.id : null, true);
  }

  function parameters() {
    return {
      snapshot: src.id,
      q: $('q')
        .value.trim()
        .replace(/^([0-9a-f]{16})\.gfxi$/i, '$1'),
      category: $('cat').value,
      field: $('scope').value,
      image: $('availability').value,
    };
  }

  function thumbnail(row, large = false) {
    const urls = Object.values(row.images).filter(Boolean);
    if (!urls.length) {
      const label = Object.keys(row.images).length ? 'Image unavailable' : 'No image';
      return large
        ? '<div class="art missing">' + label + '</div>'
        : '<span class="thumb missing" title="' + label + '">&mdash;</span>';
    }
    const img = '<img loading="lazy" alt="" src="' + esc(urls[0]) + '">';
    return large
      ? '<button class="art" aria-label="Preview image" id="openImage">' +
          img +
          '<span>HITMAPS' +
          (urls.length > 1 ? ' · ' + urls.length + ' images' : '') +
          '</span></button>'
      : '<span class="thumb" data-preview>' + img + '</span>';
  }

  function clearDetails() {
    detailRequest?.abort();
    tabRequest?.abort();
    detail = null;
    for (const k of ['summary', 'tabs', 'body']) $(k).replaceChildren();
  }

  async function loadList(start = 0, wanted = null, refresh = false) {
    clearTimeout(timer);
    listRequest = request(listRequest);
    const { signal } = listRequest;
    closeExportMenu();
    exportRequest?.abort();
    setExportProgress(null);
    clearDetails();
    $('count').textContent = 'Searching…';
    $('rows').replaceChildren();
    $('page').textContent = '';
    $('prev').disabled = $('next').disabled = $('resultsExport').disabled = true;
    try {
      if (refresh) {
        const counts = await api('categories', { snapshot: src.id }, signal);
        if (signal.aborted) return;
        options(
          'cat',
          [
            ['', 'All categories'],
            ...Object.entries(counts).map(([c, n]) => [c, c + ' · ' + formatNumber(n)]),
          ],
          refresh && initialLoad ? query.cat : $('cat').value,
        );
      }
      initialLoad = false;
      const args = parameters();
      if (args.field === 'gfxi' && args.q && !/^[a-f0-9]{16}$/i.test(args.q))
        throw Error('Enter a 16-digit GFXI hash.');
      offset = Math.max(0, Math.min(2147483647, Math.floor(start / size) * size));
      const { results, total } = await api('entries', { ...args, offset, limit: size }, signal);
      if (signal.aborted) return;
      if (offset >= total && offset) return loadList(0, wanted);
      $('count').textContent = formatNumber(total) + ' entries';
      $('prev').disabled = !offset;
      $('next').disabled = offset + size >= total;
      $('resultsExport').disabled = !total;
      $('page').textContent = total ? offset / size + 1 + ' / ' + Math.ceil(total / size) : '0 / 0';
      $('rows').innerHTML =
        results
          .map(
            (row) =>
              `<button class="row" data-entry="${esc(row.id)}">${thumbnail(row)}<span class="entry"><b>${esc(row.name)}</b><span class="guid">${esc(row.id)}</span></span>${pill(row.category)}</button>`,
          )
          .join('') || '<p class="emptyNote">No entries match these filters.</p>';
      $('rows').scrollTop = 0;
      const id = validID(wanted) ? wanted.toLowerCase() : results[0]?.id;
      if (id) openEntry(id, false, false, !!wanted);
      else {
        const params = new URLSearchParams({ snapshot: src.id });
        for (const k of fields) if ($(k).value) params.set(k, $(k).value);
        history.replaceState(null, '', '#repository?' + params);
      }
    } catch (e) {
      if (!signal.aborted) {
        $('count').textContent = 'Search unavailable';
        error($('rows'), e);
      }
    }
  }

  async function openEntry(id, preview = false, focus = false, initial = false) {
    clearDetails();
    detailRequest = request(detailRequest);
    const { signal } = detailRequest;
    $('summary').textContent = 'Loading entry…';
    for (const row of $('rows').children) row.classList.toggle('active', row.dataset.entry === id);
    tabSettings.clear();
    tabScroll.clear();
    if (initial) {
      const saved = Object.fromEntries(
        Object.entries(query).filter(([k]) =>
          /^(propertyQuery|jsonQuery|match|history\w+|refQuery|refCategory|order|changes|before|after)$/.test(
            k,
          ),
        ),
      );
      tabSettings.set(tab, saved);
    }
    try {
      const path = 'entries/' + id;
      const [data, relationships] = await Promise.all([
        api(path, { snapshot: src.id }, signal),
        api(path + '/references', { snapshot: src.id }, signal),
      ]);
      if (signal.aborted) return;
      data.links = await resolveProperties([data], signal);
      if (signal.aborted) return;
      detail = data;
      refs = relationships;
      revisionMap = null;
      $('summary').innerHTML =
        `<div class="bar"><small>Entry details</small>${pill(data.category)}</div>${thumbnail(data, true)}<h2>${esc(data.name)}</h2><span class="guid">${esc(data.id)}</span><div class="flex">${entryActions()}</div>`;
      $('copyid').onclick = () => copyWithFeedback($('copyid'), data.id);
      $('copylink').onclick = () => copyWithFeedback($('copylink'), location.href);
      $('copyjson').onclick = () => copyWithFeedback($('copyjson'), data.entry);
      $('save').onclick = () => save(pretty(data.entry), data.id + '.json', 'application/json');
      if ($('openImage')) $('openImage').onclick = () => openImage();
      showTab(tab);
      if (preview) openImage();
      else if (focus && innerWidth <= 850) $('details').scrollIntoView();
    } catch (e) {
      if (!signal.aborted) error($('summary'), e);
    }
  }

  async function showTab(next) {
    if (!detail) return;
    if ($('body').children.length) saveTabScroll(tab);
    tabRequest = request(tabRequest);
    const { signal } = tabRequest;
    tab = next;
    viewParams = { ...tabSettings.get(tab) };
    restoring = new URLSearchParams(viewParams);
    $('tabs').innerHTML = tabs
      .map(
        (t) =>
          `<button class="${tab === t ? 'on' : ''}" aria-pressed="${tab === t}" data-tab="${t}">${t}</button>`,
      )
      .join('');
    $('body').textContent = 'Loading…';
    $('body').scrollTop = 0;
    propertyLinks = detail.links;
    syncLink();
    try {
      if (tab === 'Overview') overview(detail.entry);
      else if (tab === 'JSON') jsonTab(detail.entry);
      else if (tab === 'References') references();
      else {
        if (!revisionMap) {
          const history = await api('entries/' + detail.id + '/history', {}, signal);
          if (signal.aborted) return;
          revisionMap = Object.fromEntries(
            history.map((r) => [sourceById.get(r.snapshot).content, r.revision]),
          );
        }
        historyView(detail.entry);
      }
      restoreTabScroll(tab);
    } catch (e) {
      if (!signal.aborted) error($('body'), e);
    }
  }

  async function fetchDiff(before, after, host) {
    const { signal } = tabRequest;
    try {
      const data = await api(
        'entries/' + detail.id + '/compare',
        { before: before.id, after: after.id },
        signal,
      );
      if (signal.aborted) return;
      data.links = await resolveProperties([data.before, data.after], signal);
      return data;
    } catch (e) {
      if (!signal.aborted) error(host, e);
    }
  }

  // REPO sometimes represents runtime IDs as decimal strings. Preserve all 56 bits.
  async function resolveProperties(items, signal) {
    const links = new Map(items.flatMap((item) => item.resources).map((r) => [r.hash, r]));
    const pending = new Set();
    function visit(value) {
      if (value && typeof value === 'object') Object.values(value).forEach(visit);
      if (
        typeof value === 'string' &&
        /^\d{13,17}$/.test(value) &&
        BigInt(value) < 2n ** 56n &&
        !links.has(value)
      )
        pending.add(value);
    }
    for (const item of items) visit(item.entry);
    const ids = [...pending];
    async function worker() {
      while (ids.length && !signal.aborted) {
        const decimal = ids.pop();
        const hash = BigInt(decimal).toString(16).toUpperCase().padStart(16, '0');
        if (!decimalCache.has(hash)) {
          try {
            const response = await fetch('/api/search?q=' + hash + '&limit=5', { signal });
            if (!response.ok) continue;
            const data = await response.json();
            decimalCache.set(hash, data.results.find((r) => r.hash === hash && r.path) || null);
          } catch (e) {
            if (signal.aborted) throw e;
            continue;
          }
        }
        if (decimalCache.get(hash)) links.set(decimal, decimalCache.get(hash));
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, ids.length) }, worker));
    return links;
  }

  function resource(value) {
    if (typeof value !== 'string') return;
    return propertyLinks.get(String(value).split('.')[0].toUpperCase());
  }
  function resourceKeywords(value) {
    const r = resource(value);
    return r ? [r.hash, r.type, r.path].join(' ') : '';
  }
  function propertyResource(value) {
    const r = resource(value);
    return r
      ? `<div class="resourcePath"><a href="#explore?q=${r.hash}&t=${r.type}">${esc(r.path || r.hash + '.' + r.type)} ↗</a></div>`
      : '';
  }

  function mappingPanel() {
    function field(name, value, href) {
      return `<div class="mapField"><small>${name}</small><code>${href ? '<a href="' + href + '">' + esc(value) + ' ↗</a>' : esc(value)}</code><div>${copyIcon('value', name, 'data-copy="' + esc(value) + '"', 'Copy ' + name)}</div></div>`;
    }
    return Object.keys(detail.images)
      .map((path) => {
        const maps = detail.mappings.filter((m) => m.image === path);
        return (
          '<div class="maps"><small>Image mapping</small><article>' +
          field('REPO path', path) +
          maps
            .map(
              (m) =>
                field('GFXI hash', m.hash, '#explore?t=GFXI&q=' + m.hash) +
                (m.path ? field('GFXI path', m.path) : ''),
            )
            .join('') +
          '</article></div>'
        );
      })
      .join('');
  }

  function references() {
    const categories = [
      ...new Set([...refs.incoming, ...refs.outgoing].map((r) => r.category)),
    ].sort(sort);
    $('body').innerHTML =
      `<div class="refTools"><input id="refFind" type="search" aria-label="Search references" placeholder="Search by name, GUID or category…"><select id="refCategory" aria-label="Reference category"></select><button id="refReset">${$('reset').innerHTML}</button></div><div id="refList"></div>`;
    options(
      'refCategory',
      [['', 'All categories'], ...categories.map((c) => [c, c])],
      viewParams.refCategory,
    );
    $('refFind').value = viewParams.refQuery || '';
    function filter() {
      viewParams.refQuery = $('refFind').value;
      viewParams.refCategory = $('refCategory').value;
      $('refReset').disabled = !viewParams.refQuery && !viewParams.refCategory;
      $('refList').innerHTML = ['Outgoing', 'Incoming']
        .map((direction) => {
          const all = refs[direction.toLowerCase()];
          const rows = all.filter(
            (r) =>
              (!viewParams.refCategory || r.category === viewParams.refCategory) &&
              [r.name, r.id, r.category]
                .join(' ')
                .toLowerCase()
                .includes(viewParams.refQuery.toLowerCase()),
          );
          return `<details class="refGroup" ${rows.length ? 'open' : ''}><summary><small>${direction} · ${rows.length === all.length ? all.length : rows.length + ' / ' + all.length}</small></summary>${rows.map((r) => `<a class="row" href="${entryLink(r.id)}"><span class="entry"><b>${esc(r.name)}</b><span class="guid">${esc(r.id)}</span></span>${pill(r.category)}${symbol('arrow_outward', '↗')}</a>`).join('') || '<p>No matching references.</p>'}</details>`;
        })
        .join('');
      syncLink();
    }
    $('refFind').oninput = $('refCategory').onchange = filter;
    $('refReset').onclick = () => {
      $('refFind').value = $('refCategory').value = '';
      filter();
    };
    filter();
  }

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      prompt('Copy', value);
      return false;
    }
  }
  function save(value, file, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([value], { type }));
    link.download = file;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }

  function closeExportMenu() {
    $('exportMenu').hidden = true;
    $('resultsExport').setAttribute('aria-expanded', 'false');
  }

  function bindExportMenu() {
    const control = $('exportControl');
    const trigger = $('resultsExport');
    const menu = $('exportMenu');
    const items = [...menu.querySelectorAll('button')];

    trigger.onclick = () => {
      if (exportRequest && !exportRequest.signal.aborted) {
        exportRequest.abort();
        setExportProgress(null);
        return;
      }
      if (!menu.hidden) return closeExportMenu();
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      items[0].focus({ preventScroll: true });
    };
    for (const item of items) {
      item.onclick = () => {
        closeExportMenu();
        trigger.focus({ preventScroll: true });
        exportResults(item.dataset.format);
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

  function setExportProgress(percent) {
    $('exportLabel').textContent = percent === null ? 'Export' : percent + '%';
    $('resultsExport').title = percent === null ? 'Export all filtered entries' : 'Cancel export';
  }

  async function exportResults(format) {
    setExportProgress(0);
    exportRequest = request(exportRequest);
    const { signal } = exportRequest;
    const args = parameters();
    const rows = [];
    try {
      let total;
      do {
        const page = await api('entries', { ...args, limit: 250, offset: rows.length }, signal);
        if (signal.aborted) return;
        total = page.total;
        rows.push(...page.results);
        setExportProgress(total ? Math.round((rows.length / total) * 100) : 100);
        if (!page.results.length) break;
      } while (rows.length < total);
      const csv = format === 'csv';
      const data = csv
        ? [
            'GUID,Name,Category',
            ...rows.map((r) => [r.id, r.name, r.category].map(csvCell).join(',')),
          ].join('\r\n')
        : pretty(rows);
      save(data, 'repository-' + src.id + '.' + format, csv ? 'text/csv' : 'application/json');
    } catch (e) {
      if (!signal.aborted) $('count').textContent = 'Export failed';
    } finally {
      if (!signal.aborted) {
        setExportProgress(null);
        exportRequest.abort();
      }
    }
  }

  function openImage() {
    const images = Object.entries(detail.images).filter(([, url]) => url);
    if (!images.length) return;
    let slide = 0;
    const dialog = $('preview');
    function show(delta) {
      slide = (slide + delta + images.length) % images.length;
      const [path, url] = images[slide];
      $('previewTitle').textContent = detail.name;
      $('previewSource').textContent = 'HITMAPS';
      $('previewNav').hidden = images.length < 2;
      $('previewCount').textContent = slide + 1 + ' / ' + images.length;
      $('previewPath').textContent = path;
      $('previewOriginal').href = url;
      $('previewStatus').textContent = '';
      const img = new Image();
      img.alt = detail.name;
      img.onerror = () => {
        if (img.isConnected) $('previewStatus').textContent = 'Image unavailable.';
      };
      img.src = url;
      $('previewStage').replaceChildren(img);
      $('previewDownload').onclick = async () => {
        try {
          const response = await fetch(url, { signal: lifetime });
          if (!response.ok) throw Error();
          save(
            await response.blob(),
            path.split('/').pop(),
            response.headers.get('content-type') || 'image/jpeg',
          );
        } catch {
          if (!lifetime.aborted)
            $('previewStatus').textContent = 'Use Open original to save this image.';
        }
      };
    }
    $('previewPrev').onclick = () => show(-1);
    $('previewNext').onclick = () => show(1);
    $('previewClose').onclick = () => dialog.close();
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.close();
    };
    dialog.onkeydown = (e) => {
      if (e.key === 'ArrowLeft') show(-1);
      if (e.key === 'ArrowRight') show(1);
    };
    show(0);
    dialog.showModal();
  }

  function bind() {
    $('app').addEventListener(
      'error',
      (event) => {
        const img = event.target;
        if (img.matches?.('.thumb img,.art img')) {
          img.hidden = true;
          img.parentElement.classList.add('imageFailed');
        }
      },
      true,
    );
    lifetime.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        CSS.highlights?.delete('json-active');
        CSS.highlights?.delete('json-hits');
      },
      { once: true },
    );
    $('kind').onchange =
      $('game').onchange =
      $('ver').onchange =
      $('arc').onchange =
        (e) => {
          const choices = sources.filter((s) => s.dynamic === ($('kind').value === 'dynamic'));
          const byGame = choices.filter((s) => s.game === $('game').value);
          const byVersion = byGame.filter((s) => s.build === Number($('ver').value));
          const next =
            e.target.id === 'arc'
              ? byVersion.find((s) => s.id === Number($('arc').value))
              : e.target.id === 'ver'
                ? byVersion.find((s) => s.archive === src.archive) || latest(byVersion)
                : latest(byGame) || latest(choices);
          if (next) {
            if ($('q').value === detail?.id) $('q').value = '';
            selectSource(next);
          }
        };
    $('q').oninput = () => {
      clearTimeout(timer);
      listRequest?.abort();
      timer = setTimeout(() => loadList(), SEARCH_DELAY_MS);
    };
    $('q').onkeydown = (e) => {
      if (e.key === 'Enter') loadList();
    };
    for (const k of ['availability', 'scope', 'cat']) $(k).onchange = () => loadList();
    $('reset').onclick = () => {
      $('q').value = $('cat').value = $('availability').value = '';
      $('scope').value = 'all';
      loadList();
    };
    $('prev').onclick = () => loadList(offset - size);
    $('next').onclick = () => loadList(offset + size);
    bindExportMenu();
    $('rows').onclick = (e) => {
      const row = e.target.closest('[data-entry]');
      if (row) openEntry(row.dataset.entry, !!e.target.closest('[data-preview]'), true);
    };
    $('tabs').onclick = (e) => {
      const target = e.target.closest('[data-tab]');
      if (target) showTab(target.dataset.tab);
    };
    $('body').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.jsonValue !== undefined) copyWithFeedback(b, JSON.parse(b.dataset.jsonValue));
      if (b.dataset.copy !== undefined) copyWithFeedback(b, b.dataset.copy);
      if (b.dataset.src !== undefined) {
        const next = sources[Number(b.dataset.src)];
        location.hash =
          '#repository?' +
          new URLSearchParams({
            snapshot: next.id,
            id: detail.id,
            tab: 'History',
            q: detail.id,
            scope: 'name',
          });
      }
    };
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.defaultPrevented || $('preview').open) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
          const target = $('propertyFind') || $('jsonFind') || $('refFind') || $('historyFind');
          if (target) {
            e.preventDefault();
            target.focus();
            target.select();
          }
          return;
        }
        if ($('compareDialog')?.open) return;
        if (e.altKey && /^[1-5]$/.test(e.key)) {
          e.preventDefault();
          showTab(tabs[Number(e.key) - 1]);
          return;
        }
        if (e.target.matches('input,select,textarea') || e.ctrlKey || e.altKey || e.metaKey) return;
        if (e.key === '/') {
          e.preventDefault();
          $('q').focus();
        }
        if (e.key === 'ArrowLeft') $('prev').click();
        if (e.key === 'ArrowRight') $('next').click();
      },
      { signal: lifetime },
    );
  }

  async function init() {
    $('count').textContent = 'Loading snapshots…';
    try {
      sources = (await api('snapshots')).map((s) => {
        const i = s.build;
        const server = catalog.builds[i].serverVersion;
        return {
          ...s,
          dynamic: !!server,
          version: server ? 'Server ' + server : displayVersion(i),
          ref: buildReference(i),
          date: firstRelease[i]?.[1] || '',
          clients: labels(i).filter((v) => !v.startsWith('Server ')),
        };
      });
      if (lifetime.aborted) return;
      if (!sources.length) throw Error('No repository snapshots in this database.');
      const preferred = sources.filter((s) => s.game === 'h3' && !s.dynamic);
      for (const s of sources) sourceById.set(s.id, s);
      const initial =
        sourceById.get(Number(query.snapshot)) ||
        sources.find(
          (s) =>
            s.package === Number(query.package) &&
            (!query.build || s.build === Number(query.build)),
        ) ||
        latest(preferred.length ? preferred : sources);
      const images = [
        ['', 'All entries'],
        ['any', 'With image path'],
        ['none', 'No image path'],
      ];
      if (catalog.repositoryMediaIndexed)
        images.push(['available', 'Available'], ['unavailable', 'Unavailable']);
      options('availability', images, query.availability);
      $('q').value = query.q || '';
      if (['name', 'gfxi', 'all'].includes(query.scope)) $('scope').value = query.scope;
      $('kind').disabled = !sources.some((s) => s.dynamic);
      bind();
      selectSource(initial, true);
    } catch (e) {
      error($('rows'), e);
      if (!lifetime.aborted) $('count').textContent = 'Repository unavailable';
    }
  }
  init();
}
