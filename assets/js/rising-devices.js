'use strict';

(() => {
  const {$, $$, esc, byNewest, deviceCard, loadDevices, settle} = Rising;
  const input = $('#search-input');
  let devices = [];
  let brand = '';

  /* Search */
  const clean = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  // "Redmi Note 9s/Pro" becomes "Redmi Note 9s" and "Redmi Note 9 Pro"
  const aliases = name => name.split(/\s*[\/|,]\s*/).reduce((list, part) => {
    const previous = list.at(-1);
    if (!previous || /^(redmi|poco|mi|xiaomi|realme|narzo)\b/i.test(part)) return [...list, part];
    return [...list, previous.replace(/\d.*$/, match => /^\d/.test(part) ? part : match.match(/^\d+/)[0] + ' ' + part)];
  }, []);
  const compact = text => {
    const starts = [];
    let joined = '';
    (clean(text).match(/[a-z]+|\d+/g) || []).forEach(part => { starts.push(joined.length); joined += part; });
    return {joined, starts: [...starts, joined.length]};
  };
  const contains = ({joined, starts}, part, typing) => starts.some(i => joined.startsWith(part, i) && (typing || !/\d$/.test(part) || starts.includes(i + part.length)));
  const search = typed => {
    const query = clean(typed);
    const words = query.split(/[\s\/|,()]+/).map(word => word.replace(/[^a-z0-9]/g, '')).filter(Boolean);
    const fields = device => [device.oem, device.name, device.codename, device.maintainer].join(' ');
    const names = device => device.index ||= aliases(device.name).map(name => compact(fields({...device, name})));
    const direct = devices.filter(device => clean(fields(device)).includes(query) || words.length && names(device).some(name => contains(name, words.join(''), true)));
    if (direct.length || !words.length) return direct;
    return devices.filter(device => names(device).some(name => words.every((word, i) => {
      const last = i === words.length - 1;
      const parts = word.match(/[a-z]+|\d+/g);
      if (/^\d/.test(word) && i) return contains(name, words[i - 1] + word, last);
      return contains(name, word, last) || parts.every((part, j) => /\d|.{3}/.test(part) && contains(name, part, last && j === parts.length - 1));
    })));
  };

  const render = () => {
    const count = {};
    devices.forEach(device => { count[device.oem] = (count[device.oem] || 0) + 1; });
    const brands = Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b));
    $('#brands').innerHTML = devices.length ? ['', ...brands].map(name => `<button data-brand="${esc(name)}" aria-pressed="${name === brand}">${esc(name || 'All')} ${name ? count[name] : devices.length}</button>`).join('') : '';
    const matches = search(input.value).filter(device => !brand || device.oem === brand).sort((a, b) => b.active - a.active || byNewest(a, b));
    $('#device-list').innerHTML = matches.map(device => deviceCard(device)).join('');
    $('#no-results').hidden = matches.length > 0;
    $('#no-results').textContent = devices.length ? 'No devices matched your search.' : 'Unable to load devices right now. Please try again later.';
  };

  input.addEventListener('input', render);
  $('#brands').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    brand = button.dataset.brand;
    render();
    $('#brands [aria-pressed=true]').focus({preventScroll: true});
  });

  loadDevices(list => {
    devices = list;
    render();
  }).then(settle);
})();
