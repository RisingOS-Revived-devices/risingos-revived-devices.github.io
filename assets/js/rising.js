'use strict';

(() => {
  const ROOT = new URL('../../', document.currentScript.src).href;
  const RAW = 'https://raw.githubusercontent.com/RisingOS-Revived';
  const SF = 'https://sourceforge.net/projects/risingos-revived/files/';
  const page = document.body.dataset.page;

  const $ = (selector, el = document) => el.querySelector(selector);
  const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];
  const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const num = n => Number(n || 0).toLocaleString('en-US');
  const icon = (name, size = 22) => `<svg width="${size}" height="${size}"><use href="${ROOT}assets/img/icons.svg#${name}"/></svg>`;
  const safeUrl = url => /^https:\/\//.test(url || '') ? url : /^t\.me\//.test(url || '') ? 'https://' + url : '';
  const day = (seconds, year) => new Date(seconds * 1000).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: year ? 'numeric' : undefined, timeZone: 'UTC'});
  const parseVersion = version => {
    const [number, ...name] = String(version || '').split('-');
    return {number, name: name.join('-')};
  };
  const load = async (url, type = 'json') => {
    try {
      const response = await fetch(url, {cache: 'no-cache'});
      return response.ok ? await response[type]() : null;
    } catch {
      return null;
    }
  };

  /* Theme */
  const root = document.documentElement;
  const isLight = () => root.dataset.theme === 'light';
  const themed = url => url.replace(/features(-light)?\//, isLight() ? 'features-light/' : 'features/');
  const applyTheme = () => {
    for (const attr of ['src', 'srcset']) {
      $$(`[${attr}*="/features"]`).forEach(el => {
        const url = el.getAttribute(attr);
        if (themed(url) !== url) el.setAttribute(attr, themed(url));
      });
    }
    $('meta[name=theme-color]').content = isLight() ? '#ffffff' : '#000000';
    $('#theme-toggle').setAttribute('aria-label', isLight() ? 'Switch to dark theme' : 'Switch to light theme');
  };
  $('#theme-toggle').addEventListener('click', () => {
    const change = () => {
      root.dataset.theme = isLight() ? 'dark' : 'light';
      applyTheme();
      try { localStorage.setItem('theme', root.dataset.theme); } catch {}
    };
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion:reduce)').matches) document.startViewTransition(change);
    else change();
  });
  addEventListener('pageshow', e => {
    if (!e.persisted) return;
    try { root.dataset.theme = localStorage.getItem('theme') || 'dark'; } catch {}
    applyTheme();
  });
  applyTheme();

  document.addEventListener('error', e => {
    const fallback = e.target.dataset?.fallback;
    if (!fallback) return;
    delete e.target.dataset.fallback;
    e.target.src = fallback;
  }, true);

  /* Devices */
  let latest = '';
  const fullName = (oem, name) => /pixel|redmi|poco|galaxy|xiaomi|realme/i.test(name) ? name : oem + ' ' + name;
  const groupDevices = list => {
    const map = new Map();
    for (const entry of list) {
      if (!map.has(entry.codename)) {
        const oem = entry.oem === 'xiaomi' ? 'Xiaomi' : entry.oem;
        const name = String(entry.device).replace(/^Google /, '').replace(/\s*\/\s*(?=Redmi|Poco|Narzo|Mi )/gi, ' / ').replace(/\s*\|\s*/g, ' / ').replace(/ +/g, ' ');
        map.set(entry.codename, {
          codename: entry.codename, oem, name: fullName(oem, name), maintainer: String(entry.maintainer).trim(), avatar: entry.maintainer_avatar,
          telegram: safeUrl(entry.telegram), active: entry.status === 'active', image: String(entry.device_avatar || '').replace(/^\/+/, ''), builds: []
        });
      }
      map.get(entry.codename).builds.push(entry);
    }
    for (const device of map.values()) {
      device.builds.sort((a, b) => b.timestamp - a.timestamp);
      device.newest = device.builds.find(build => build.download) || device.builds[0];
      device.telegram ||= device.builds.map(build => safeUrl(build.telegram)).find(Boolean) || '';
    }
    return [...map.values()];
  };
  const byNewest = (a, b) => b.newest.timestamp - a.newest.timestamp;
  const deviceUrl = device => `${ROOT}downloads/?codename=${encodeURIComponent(device.codename)}`;
  const devicePhoto = device => `src="${esc(ROOT + device.image)}"`;
  const avatar = (url, size) => {
    const src = safeUrl(url);
    return `src="${esc(/^https:\/\/avatars\.githubusercontent\.com\//.test(src) ? src + (src.includes('?') ? '&' : '?') + 's=' + size : src)}" data-fallback="${ROOT}assets/img/default-profile.png"`;
  };
  const versionTag = build => {
    const {number} = parseVersion(build.version);
    return `<span class="tag${number === latest ? ' latest' : ''}">v${esc(number)}</span>`;
  };
  const deviceCard = (device, withDate) => `
    <a class="device${device.active ? '' : ' dropped'}" href="${esc(deviceUrl(device))}">
      ${versionTag(device.newest)}
      <div class="photo"><img ${devicePhoto(device)} alt="" loading="lazy"></div>
      <b>${esc(device.name)}</b>
      <div class="meta"><span>${esc(device.codename)}</span><span>${device.active ? withDate ? day(device.newest.timestamp) : '' : 'Dropped'}</span></div>
    </a>`;

  // Renders with the copy in this repo first, then again only if the live list is different.
  const loadDevices = async render => {
    const show = list => {
      const devices = groupDevices(list);
      latest = devices.map(device => parseVersion(device.newest.version).number).sort((a, b) => b.localeCompare(a, 'en', {numeric: true}))[0] || '';
      render(devices);
    };
    const live = load(`${RAW}-devices/RisingOS_Web/refs/heads/main/devices.json`);
    const local = await load(ROOT + 'devices.json');
    if (local) show(local);
    live.then(list => {
      if (list ? JSON.stringify(list) !== JSON.stringify(local) : !local) show(list || []);
    });
    if (!local) await live;
  };

  /* Animations */
  const animated = !!window.matchMedia && !matchMedia('(prefers-reduced-motion:reduce)').matches && 'IntersectionObserver' in window && !!Element.prototype.animate;
  const EASE = 'cubic-bezier(.2,.7,.2,1)';
  let clicked = '';
  const reveal = selector => {
    if (!animated) return;
    const observer = new IntersectionObserver(entries => entries.filter(entry => entry.isIntersecting).forEach(({target: el}, i) => {
      observer.unobserve(el);
      el.classList.remove('waiting');
      if (el.matches('.months')) $$('span', el).forEach((bar, j) => bar.animate([{transform: 'scaleY(0)'}, {transform: 'none'}], {duration: 500, delay: j * 14, easing: EASE, fill: 'backwards'}));
      else if (el.matches('.track')) el.firstElementChild.animate([{transform: 'scaleX(0)'}, {transform: 'none'}], {duration: 700, easing: EASE, fill: 'backwards'});
      else if (!clicked) el.animate([{opacity: 0, transform: 'translateY(14px)'}, {opacity: 1, transform: 'none'}], {duration: 320, delay: Math.min(i, 3) * 40, easing: EASE, fill: 'backwards'});
    }), {root: document, rootMargin: '0px 0px 10% 0px'});
    $$(selector).forEach(el => { el.classList.add('waiting'); observer.observe(el); });
    $$('.months,.track').forEach(el => observer.observe(el));
  };

  /* Menu */
  const menu = $('#menu');
  const toggle = $('#menu-toggle');
  const closeMenu = () => { menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); };
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', menu.classList.toggle('open')));
  menu.addEventListener('click', e => { if (e.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  document.addEventListener('pointerdown', e => { if (menu.classList.contains('open') && !e.target.closest('.topbar')) closeMenu(); });
  document.addEventListener('touchstart', () => {}, {passive: true});

  // Content arrives after the page opens, so the position is set again once it is there.
  let moved = false;
  ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(type => addEventListener(type, () => { moved = true; }, {passive: true, once: true}));
  addEventListener('pagehide', () => history.replaceState({...history.state, y: scrollY}, ''));
  const settle = () => {
    if (moved) return;
    const returning = ['back_forward', 'reload'].includes(performance.getEntriesByType?.('navigation')[0]?.type);
    const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (returning && history.state?.y) scrollTo({top: history.state.y, behavior: 'instant'});
    else if (target) target.scrollIntoView({behavior: 'instant'});
  };

  const preloadImages = () => {
    if (navigator.connection?.saveData) return;
    const queue = $$('img[loading=lazy]');
    const next = () => {
      const img = queue.shift();
      if (!img) return;
      img.loading = 'eager';
      if (img.complete) return next();
      img.addEventListener('load', next, {once: true});
      img.addEventListener('error', next, {once: true});
    };
    for (let i = 0; i < 6; i++) next();
  };
  const whenIdle = () => {
    const idle = window.requestIdleCallback || (fn => setTimeout(fn, 200));
    if (document.readyState === 'complete') idle(preloadImages);
    else addEventListener('load', () => idle(preloadImages));
  };

  window.Rising = {ROOT, RAW, SF, $, $$, esc, num, icon, safeUrl, day, parseVersion, load, byNewest, devicePhoto, avatar, versionTag, deviceCard, loadDevices, reveal, settle, whenIdle};

  /* What's new */
  const HOME_FEATURES = ['Krypton', 'New Settings home', 'Stock Quick Settings', 'One UI Split Quick Settings'];
  const feature = (item, size) => {
    const src = themed(ROOT + item.image);
    const picture = item.size === 'wide'
      ? `<picture><source media="(max-width:879px)" srcset="${esc(src.replace('.webp', '-phone.webp'))}" width="1080" height="1100"><img src="${esc(src)}" alt="" loading="lazy" width="2448" height="1060"></picture>`
      : `<img src="${esc(src)}" alt="" loading="lazy" width="1300" height="1100">`;
    return `<article class="feature ${esc(size)}"><div><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></div>${picture}</article>`;
  };

  if (page === 'whats-new') {
    load(ROOT + 'assets/data/whats-new.json').then(releases => {
      if (!releases) return;
      $('#releases').innerHTML = releases.map(release => `
        <section class="release">
          <h2><img src="${esc(ROOT + release.banner)}" alt="RisingOS ${esc(release.version)} ${esc(release.name)}, ${esc(release.base)}" width="2100" height="1000"${release.banner_position ? ` style="object-position:${esc(release.banner_position)}"` : ''}></h2>
          <div class="features">${release.screens.map(item => feature(item, item.size)).join('')}</div>
          ${safeUrl(release.changelog) ? `<a class="btn ghost large full-log" href="${esc(release.changelog)}">${icon('github')}Full changelog on GitHub</a>` : ''}
          ${release.note ? `<p class="note">${esc(release.note)}</p>` : ''}
        </section>`).join('');
      reveal('.release h2,.release .feature');
      settle();
      whenIdle();
    });
  }

  if (page !== 'home') return;

  /* Home */
  const fill = (key, text) => $$(`[data-fill=${key}]`).forEach(el => { el.textContent = text; });
  let team = [];
  let people = [];

  const renderHome = devices => {
    if (!devices.length) return;
    const active = devices.filter(device => device.active).sort(byNewest);
    $('#facts').innerHTML = `<div><dt>Devices on Android 17</dt><dd>${active.filter(device => parseInt(device.newest.version) >= 9).length}</dd></div>`;
    $('#recent').innerHTML = active.slice(0, 8).map(device => deviceCard(device, true)).join('');
    fill('devices', `All ${devices.length} devices`);

    const map = new Map();
    active.forEach(device => {
      const key = device.maintainer.toLowerCase();
      const person = map.get(key) || {name: device.maintainer, avatar: device.avatar, group: '', devices: []};
      person.group ||= device.telegram;
      person.devices.push(device);
      map.set(key, person);
    });
    const maintainers = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
    fill('maintainers', `${maintainers.length} device maintainers`);
    const core = team.map(member => ({
      name: member.name, avatar: member.avatar, role: String(member.position).replace(/ \| /g, ', '), github: safeUrl(member.github),
      telegram: member.telegram_username ? 'https://t.me/' + encodeURIComponent(member.telegram_username.replace(/^@+/, '')) : '',
      devices: maintainers.find(person => person.avatar === member.avatar)?.devices || []
    }));
    people = [...core, ...maintainers];
    const breakable = name => esc(name).replace(/([a-z0-9|])(?=[A-Z])/g, '$1<wbr>');
    $('#core').innerHTML = core.map((person, i) => `<button data-person="${i}" aria-haspopup="dialog"><img class="glow" ${avatar(person.avatar, 200)} alt=""><img ${avatar(person.avatar, 200)} alt="" width="200" height="200"><span><b>${esc(person.name)}</b>${esc(person.role)}</span></button>`).join('');
    $('#maintainers').innerHTML = maintainers.map((person, i) => `<button data-person="${i + core.length}" aria-haspopup="dialog"><img ${avatar(person.avatar, 200)} alt="" loading="lazy" width="200" height="200"><b>${breakable(person.name)}</b></button>`).join('');
  };

  const profile = $('#profile');
  const openProfile = person => {
    const count = person.devices.length;
    const contact = (name, label, url) => url ? `<a href="${esc(url)}">${icon(name)}${label}</a>` : '';
    profile.innerHTML = `<img class="glow" ${avatar(person.avatar, 460)} alt=""><button class="close" aria-label="Close">${icon('close')}</button>
      <div class="scroll">
        <div class="person"><img ${avatar(person.avatar, 460)} alt=""><h2 id="profile-name">${esc(person.name)}</h2><p>${esc(person.role || 'Device maintainer')}</p>
          <div class="contacts">${contact('telegram', person.telegram ? 'Telegram' : 'Telegram group', person.telegram || person.group)}${contact('github', 'GitHub', person.github)}</div></div>
        ${count ? `<h3>Maintains ${count} device${count > 1 ? 's' : ''}</h3><div class="their-devices">${person.devices.map(device => `<a href="${esc(deviceUrl(device))}"><img ${devicePhoto(device)} alt=""><span><b>${esc(device.name)}</b>${esc(device.codename)}</span>${versionTag(device.newest)}</a>`).join('')}</div>` : ''}
      </div>`;
    profile.showModal();
  };
  $('#people').addEventListener('click', e => {
    const button = e.target.closest('[data-person]');
    if (button) openProfile(people[button.dataset.person]);
  });
  profile.addEventListener('click', e => { if (e.target === profile || e.target.closest('.close')) profile.close(); });

  /* Statistics */
  const VERSIONS = ['6.x', '7.x', '8.x', '9.x'];
  const loadStats = async () => {
    const range = `?start_date=2025-02-01&end_date=${new Date().toISOString().slice(0, 10)}`;
    const results = await Promise.all(VERSIONS.map(version => load(`${SF}${version}/stats/json${range}`)));
    if (results.some(result => !Array.isArray(result?.downloads))) return null;
    const stats = {months: [], countries: []};
    const months = new Map();
    const countries = new Map();
    results.forEach((result, i) => {
      result.downloads.forEach(([date, count]) => {
        const month = String(date).slice(0, 7);
        if (!months.has(month)) months.set(month, VERSIONS.map(() => 0));
        months.get(month)[i] += count;
      });
      (result.countries || []).forEach(([name, count]) => countries.set(name, (countries.get(name) || 0) + count));
    });
    stats.months = [...months].sort(([a], [b]) => a.localeCompare(b));
    stats.countries = [...countries].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return stats.months.some(([, counts]) => counts.some(Boolean)) ? stats : null;
  };

  const renderStats = ({months, countries}) => {
    const sum = list => list.reduce((a, b) => a + b, 0);
    const monthTotals = months.map(([, counts]) => sum(counts));
    const totals = VERSIONS.map((_, i) => sum(months.map(([, counts]) => counts[i])));
    const total = sum(totals);
    const highest = Math.max(...monthTotals, 1);
    const label = month => new Date(month + '-15').toLocaleDateString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
    const newestFirst = list => list.map((value, i) => [value, i]).reverse();
    const tone = i => 'v' + (VERSIONS.length - 1 - i);
    // A version too small to be seen in a bar joins the biggest one; the exact numbers show up on tap.
    const stack = counts => {
      const top = counts.indexOf(Math.max(...counts));
      const tiny = counts.map((count, i) => i !== top && count < highest * .036);
      const rest = sum(counts.filter((_, i) => tiny[i]));
      return newestFirst(counts).map(([count, i]) => tiny[i] || !count ? '' : `<i class="${tone(i)}" style="flex-grow:${i === top ? count + rest : count}"></i>`).join('');
    };
    const spoken = counts => newestFirst(counts).map(([count, i]) => count ? `, ${num(count)} of RisingOS ${VERSIONS[i]}` : '').join('');
    const board = (counts, all) => newestFirst(counts).map(([count, i]) => `<div class="${tone(i)}"><b>${num(count)}</b><span>RisingOS ${VERSIONS[i]}</span><div class="track"><i style="width:${(count / (all || 1) * 100).toFixed(1)}%"></i></div></div>`).join('');

    $('#stats-title').innerHTML = `<span style="color:var(--accent-title)">${num(total)}</span> downloads and counting`;
    $('#stats').innerHTML = `
      <div class="months" role="group" aria-label="Downloads by month">${months.map(([month, counts], i) => `<button data-month="${i}" aria-pressed="false" aria-label="${label(month)}, ${num(monthTotals[i])} downloads${spoken(counts)}"><span style="height:${(monthTotals[i] / highest * 100).toFixed(1)}%">${stack(counts)}</span></button>`).join('')}</div>
      <div class="axis"><span>${label(months[0][0])}</span><b id="month" role="status"></b><span>${label(months.at(-1)[0])}</span></div>
      <div class="versions">${board(totals, total)}</div>
      <p class="countries">Most downloaded in ${countries.slice(0, 5).map(([name, count]) => `<b>${esc(name)}</b> (${num(count)})`).join(', ')}.</p>`;
    $('.months').addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      const selected = button.getAttribute('aria-pressed') !== 'true';
      const i = button.dataset.month;
      $$('.months button').forEach(el => el.setAttribute('aria-pressed', selected && el === button));
      $('#month').textContent = selected ? `${label(months[i][0])}: ${num(monthTotals[i])}` : '';
      $('.versions').innerHTML = selected ? board(months[i][1], monthTotals[i]) : board(totals, total);
    });
  };

  /* Highlights the section on screen */
  let timer;
  const highlight = () => {
    const line = innerHeight * .4;
    const atEnd = scrollY > 0 && innerHeight + scrollY >= root.scrollHeight - 2;
    const current = clicked || (atEnd ? '' : $$('[data-menu]').findLast(el => el.getBoundingClientRect().top <= line)?.dataset.menu) || '';
    $$('a', menu).forEach(link => link.getAttribute('href') === '#' + current ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current'));
  };
  const release = delay => { clearTimeout(timer); timer = setTimeout(() => { clicked = ''; }, delay); };
  addEventListener('scroll', () => clicked ? release(150) : highlight(), {passive: true});
  addEventListener('resize', highlight);
  document.addEventListener('click', e => {
    const id = e.target.closest('a[href^="#"]')?.getAttribute('href').slice(1);
    if (!id) return;
    clicked = $(`[data-menu="${id}"]`) ? id : '';
    highlight();
    release(400);
  });
  $('.topbar .logo').addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    history.replaceState(history.state, '', location.pathname);
    scrollTo({top: 0, behavior: 'smooth'});
  });

  Promise.all([
    load(ROOT + 'core-team.json').then(list => { team = list || []; }).then(() => loadDevices(renderHome)),
    load(ROOT + 'assets/data/whats-new.json').then(releases => {
      if (!releases) return;
      $('#highlights').innerHTML = releases[0].screens.filter(item => HOME_FEATURES.includes(item.title)).map(item => feature({...item, size: '', image: item.image.replace('-wide', '')}, '')).join('');
    })
  ]).then(() => {
    reveal(`.launch .container>*,.section h2,.section .lead,${innerWidth < 600 ? '.home .features' : '.home .feature'},#recent .device,.awards,.core button,.maintainers,.invite,.questions details`);
    settle();
    highlight();
    whenIdle();
  });
  loadStats().then(stats => {
    if (!stats) {
      $('#stats').innerHTML = '<p class="lead">Unable to load download statistics right now.</p>';
      return;
    }
    renderStats(stats);
    reveal('.countries');
    settle();
  });
})();
