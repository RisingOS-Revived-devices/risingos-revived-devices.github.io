'use strict';

(() => {
  const {ROOT, RAW, SF, $, $$, esc, num, icon, safeUrl, day, parseVersion, load, devicePhoto, avatar, versionTag, loadDevices, settle} = Rising;
  const view = $('#download-page');
  const codename = new URLSearchParams(location.search).get('codename') || '';
  if (!codename) {
    location.replace(ROOT + 'devices/');
    return;
  }

  const ORDER = ['GAPPS', 'CORE', 'VANILLA', 'MICROG'];
  const VARIANTS = {
    GAPPS: 'Google apps and services included.',
    CORE: 'Play Store and only a few Google apps.',
    VANILLA: 'No Google apps or services.',
    MICROG: 'microG in place of Google services.'
  };
  const gigabytes = size => (size / 1073741824).toFixed(2) + ' GB';
  const downloads = new Map();
  let archive = {};
  let guide = '';
  let device = null;
  let build = null;

  const defaultBuild = () => ORDER.map(variant => device.builds.find(b => b.variant === variant && b.download && b.version === device.newest.version)).find(Boolean) || device.newest;
  const folder = b => `${parseVersion(b.version).number.split('.')[0]}.x/${b.variant}/${device.codename}`;

  /* Variant switch: slides on tap and can be dragged */
  const slider = (variants, choose) => {
    const buttons = $$('button', variants);
    const last = buttons.length - 1;
    let current = buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true');
    let position = current;
    let touch = null;
    let dragged = false;
    const place = value => {
      position = value;
      variants.style.setProperty('--i', value);
      buttons.forEach((button, i) => button.classList.toggle('near', i === Math.round(value)));
    };
    const select = i => {
      place(i);
      if (i === current) return;
      current = i;
      buttons.forEach((button, j) => button.setAttribute('aria-pressed', j === i));
      requestAnimationFrame(() => { if (variants.isConnected && i === current) choose(buttons[i].dataset.variant); });
    };
    const point = e => {
      const rect = variants.getBoundingClientRect();
      return (e.clientX - rect.left) / rect.width * buttons.length - .5;
    };
    const drop = e => {
      if (e.pointerId !== touch?.id) return;
      touch = null;
      variants.classList.remove('dragging');
      if (dragged) select(e.type === 'pointerup' ? Math.round(position) : current);
    };
    variants.addEventListener('pointerdown', e => {
      if (e.button) return;
      const offset = point(e) - position;
      dragged = false;
      touch = {id: e.pointerId, start: e.clientX, offset: Math.abs(offset) <= .5 ? offset : 0};
    });
    variants.addEventListener('pointermove', e => {
      if (e.pointerId !== touch?.id) return;
      if (!dragged) {
        if (Math.abs(e.clientX - touch.start) < 6) return;
        dragged = true;
        variants.setPointerCapture(e.pointerId);
        variants.classList.add('dragging');
      }
      place(Math.min(last, Math.max(0, point(e) - touch.offset)));
    });
    variants.addEventListener('pointerup', drop);
    variants.addEventListener('pointercancel', drop);
    variants.addEventListener('pointerleave', () => { if (!dragged) touch = null; });
    variants.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (button && !dragged) select(buttons.indexOf(button));
      dragged = false;
    });
  };

  // Changes only what is different between two variants, so nothing blinks.
  const patch = (from, to) => {
    if (from.isEqualNode(to) || from.nodeType === 1 && from.matches('.stage,.variants,.log')) return;
    const a = [...from.children || []];
    const b = [...to.children || []];
    if (!a.length || a.length !== b.length || from.tagName !== to.tagName || from.className !== to.className || a.some((el, i) => el.tagName !== b[i].tagName)) {
      from.replaceWith(to);
      return;
    }
    for (const {name, value} of to.attributes) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
    const c = [...from.childNodes];
    const d = [...to.childNodes];
    if (c.length === d.length) c.forEach((node, i) => patch(node, d[i]));
    else a.forEach((node, i) => patch(node, b[i]));
  };

  const template = () => {
    const version = parseVersion(build.version);
    const variants = [...device.builds].sort((a, b) => ORDER.indexOf(a.variant) - ORDER.indexOf(b.variant));
    const count = downloads.get(folder(build));
    const builtOn = variant => new Date((device.builds.find(b => b.variant === variant) || device.newest).timestamp * 1000).toISOString().slice(0, 10);
    const older = (archive[device.codename] || []).filter(([, variant, date, , path]) => date <= builtOn(variant) && !device.builds.some(b => String(b.download).includes(path)));
    const versions = [...new Set(older.map(([number]) => number))];
    const shortcut = (label, url) => url ? `<a href="${esc(url)}">${label}</a>` : '';
    const link = (name, label, url) => url ? `<a href="${esc(url)}">${icon(name)}${esc(label)}</a>` : '';
    const checksum = (label, id, value) => value ? `<div class="checksum"><div><b>${label}</b><code id="${id}">${esc(value)}</code></div><button data-copy="${id}">Copy</button></div>` : '';
    const support = link('telegram', 'Telegram group', device.telegram) + link('download', 'Alternative download', safeUrl(build.download_alt)) + link('heart', 'Donate to ' + device.maintainer, safeUrl(build.paypal));
    const file = ([, variant, date, size, path]) => `<a href="${SF + path.split('/').map(encodeURIComponent).join('/')}/download"><b>${esc(variant)}</b><span>${day(Date.parse(date) / 1000, true)}</span><i>${gigabytes(size)}</i>${icon('download')}</a>`;
    const dialog = older.length ? `
      <dialog id="older" aria-labelledby="older-title">
        <div class="dialog-head"><div><h2 id="older-title">Older versions</h2><p>${esc(device.name)}</p></div><button id="close-older" aria-label="Close">${icon('close')}</button></div>
        <div class="older">${versions.map(number => `<section><h3>RisingOS ${esc(number)}</h3>${older.filter(item => item[0] === number).map(file).join('')}</section>`).join('')}${count === null ? '' : `<a class="all-builds" href="${esc(SF + folder(build))}">All builds on SourceForge</a>`}</div>
      </dialog>` : '';
    return `
      <div class="container">
        <a class="back" href="${ROOT}devices/">${icon('back', 20)}All devices</a>
        <div class="product">
          <div class="stage"><img ${devicePhoto(device)} alt="${esc(device.name)}"></div>
          <div>
            ${versionTag(build)}
            <h1>${esc(device.name)}</h1>
            <p class="subtitle">RisingOS ${esc(version.number)} ${esc(version.name)}${variants.length < 2 ? ', ' + esc(build.variant) : ''}${device.active ? '' : ', no longer maintained'}</p>
            ${variants.length < 2 ? '' : `<div class="variants" role="group" aria-label="Variant" style="--n:${variants.length};--i:${variants.indexOf(build)}"><i class="thumb"></i>${variants.map(b => `<button${b === build ? ' class="near"' : ''} data-variant="${esc(b.variant)}" aria-pressed="${b === build}">${esc(b.variant)}</button>`).join('')}</div>`}
            ${VARIANTS[build.variant] ? `<p class="variant-note">${VARIANTS[build.variant]}</p>` : ''}
            ${safeUrl(build.download) ? `<a class="btn large" href="${esc(build.download)}">${icon('download')}Download${build.filesize ? ' ' + gigabytes(build.filesize) : ''}</a>` : `<a class="btn large" href="${esc(SF + folder(build))}">${icon('folder')}Open builds folder</a>`}
            <div class="shortcuts">${shortcut('Recovery', safeUrl(build.recovery))}${shortcut('Flash guide', guide && 'https://github.com/RisingOS-Revived/official_devices/blob/fifteen/OTA/guide/' + encodeURIComponent(guide))}${older.length ? '<button id="open-older">Older versions</button>' : shortcut('Older versions', !archive[device.codename] && count !== null && SF + folder(build))}</div>
            <p class="terms-note">Back up first. By downloading, you accept the <a href="${ROOT}terms/">Terms</a>.</p>
            <dl class="specs">
              <div><dt>Maintainer</dt><dd class="maintainer"><img ${avatar(device.avatar, 80)} alt=""><span>${esc(device.maintainer)}</span></dd></div>
              <div><dt>Codename</dt><dd>${esc(device.codename)}</dd></div>
              <div><dt>Build date</dt><dd>${day(build.timestamp, true)}</dd></div>
              ${count === null ? '' : `<div><dt>Downloads, ${esc(version.number.split('.')[0])}.x ${esc(build.variant)}</dt><dd>${count === undefined ? '…' : num(count)}</dd></div>`}
            </dl>
          </div>
        </div>
        <div class="details">
          <div class="column">
            <section><h2>Changelog</h2><div class="log collapsed"><pre id="log">Loading…</pre><button id="show-all" hidden>Show all</button></div></section>
          </div>
          <div class="column">
            ${support ? `<section class="support"><h2>Support</h2><div class="links">${support}</div></section>` : ''}
            ${build.md5 || build.sha256 ? `<section><h2>Verify checksums</h2>${checksum('MD5', 'md5', build.md5)}${checksum('SHA256', 'sha256', build.sha256)}</section>` : ''}
          </div>
        </div>
      </div>${dialog}`;
  };

  const update = () => {
    const next = view.cloneNode(false);
    next.innerHTML = template();
    patch(view, next);
  };

  // null means that SourceForge has no folder for this build
  const countDownloads = async () => {
    const path = folder(build);
    if (downloads.has(path)) return;
    const stats = await load(`${SF}${path}/stats/json?start_date=2025-02-01&end_date=${new Date().toISOString().slice(0, 10)}`);
    downloads.set(path, stats?.total ?? null);
    if (folder(build) === path) update();
  };

  let shownChangelog = '';
  const showChangelog = async () => {
    const url = safeUrl(build.device_changelog) || `${RAW}/official_devices/refs/heads/fifteen/OTA/changelogs/${encodeURIComponent(device.codename)}.txt`;
    if (url === shownChangelog) return;
    shownChangelog = url;
    const text = (await load(url, 'text') || '').trim().replace(/(^|[^\/\w])Rising(?:OS)?[ -]Revived\b/gi, '$1RisingOS');
    if (url !== shownChangelog) return;
    const button = $('#show-all');
    const long = text.split('\n').length > 10;
    $('#log').textContent = text || 'No changelog for this device yet.';
    $('.log').classList.toggle('collapsed', long);
    button.hidden = !long;
    button.textContent = 'Show all';
  };

  const findGuide = async () => {
    for (const file of [device.codename + '.md', device.codename + '.txt']) {
      if (!await load(`${RAW}/official_devices/refs/heads/fifteen/OTA/guide/${encodeURIComponent(file)}`, 'text')) continue;
      guide = file;
      update();
      return;
    }
  };

  const chooseVariant = variant => {
    build = device.builds.find(b => b.variant === variant) || build;
    update();
    countDownloads();
    showChangelog();
  };

  const open = () => {
    document.title = `${device.name} | RisingOS`;
    build = defaultBuild();
    shownChangelog = '';
    view.innerHTML = template();
    if ($('.variants')) slider($('.variants'), chooseVariant);
    countDownloads();
    showChangelog();
    if (!guide) findGuide();
  };

  view.addEventListener('click', e => {
    const dialog = $('#older');
    if (e.target.closest('#open-older')) {
      dialog.showModal();
      $('.older', dialog).scrollTop = 0;
    } else if (dialog && (e.target === dialog || e.target.closest('#close-older'))) {
      dialog.close();
    } else if (e.target.closest('#show-all')) {
      e.target.textContent = $('.log').classList.toggle('collapsed') ? 'Show all' : 'Show less';
    }
    const copy = e.target.closest('[data-copy]');
    if (copy) navigator.clipboard.writeText($('#' + copy.dataset.copy).textContent).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Select it'; });
  });

  load(ROOT + 'assets/data/older.json').then(data => {
    if (data) archive = data;
    return loadDevices(devices => {
      device = devices.find(({codename: name}) => name.toLowerCase() === codename.toLowerCase());
      if (device) open();
      else view.innerHTML = `<div class="container"><a class="back" href="${ROOT}devices/">${icon('back', 20)}All devices</a><h1>Device not found</h1><p class="lead">${devices.length ? `There is no RisingOS build for "${esc(codename)}".` : 'Unable to load this device right now. Please try again later.'}</p></div>`;
    });
  }).then(settle);
})();
