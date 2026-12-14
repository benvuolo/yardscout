// Mockup renderers for the no-photo tile (options A–G). Drawings and type
// only: no photo of any car is used. Runs in the lab page and, injected, on
// the live page in a test browser (nothing on the site changes).
(function (global) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex2rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A.map((v, i) => v + (B[i] - v) * t)); };
  const lum = h => { const [r, g, b] = hex2rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  let uid = 0;

  const GEO = {};
  function geo(body) {
    if (GEO[body]) return GEO[body];
    const sym = document.getElementById('illo-' + body) || document.getElementById('illo-car');
    const q = s => sym.querySelector(s);
    const bodyD = q('.il-body').getAttribute('d');
    const glassD = q('.il-glass') ? q('.il-glass').getAttribute('d') : '';
    const lineD = q('.il-line') ? q('.il-line').getAttribute('d') : '';
    const arches = [...sym.querySelectorAll('.il-arch')].map(c => ({ cx: +c.getAttribute('cx'), cy: +c.getAttribute('cy'), r: +c.getAttribute('r') }));
    const tires = [...sym.querySelectorAll('.il-tire')].map(c => +c.getAttribute('r'));
    const wheels = arches.map((a, i) => ({ ...a, tr: tires[i] }));
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '10'); svg.setAttribute('height', '10'); svg.style.cssText = 'position:absolute;left:-99px;top:0';
    const p = document.createElementNS(ns, 'path'); p.setAttribute('d', bodyD); svg.appendChild(p);
    const pg = document.createElementNS(ns, 'path'); pg.setAttribute('d', glassD || 'M0 0h1v1z'); svg.appendChild(pg);
    document.body.appendChild(svg);
    const bb = p.getBBox(), gb = pg.getBBox();
    svg.remove();
    const ground = Math.max(...wheels.map(w => w.cy + w.tr));
    return (GEO[body] = { body: bodyD, glass: glassD, line: lineD, wheels, bb: { x: bb.x, y: bb.y, w: bb.width, h: bb.height }, gb: { x: gb.x, y: gb.y, w: gb.width, h: gb.height }, ground });
  }
  // Hand-placed details per body (front faces right): lights [x,y,w,h],
  // door cut lines [x,y1,y2], handles [x,y].
  const DETAIL = {
    sedan:       { head: [182, 54, 8, 3.6], tail: [10.4, 55, 5, 3.6], doors: [[104, 48, 68], [146, 48, 57], [62, 48, 57]], handles: [[107, 52.5], [65, 52.5]] },
    coupe:       { head: [182, 55, 8, 3.6], tail: [10.4, 56, 5, 3.6], doors: [[100, 49, 68], [143, 49, 58]], handles: [[103, 53.5]] },
    hatchback:   { head: [168, 55, 8, 3.6], tail: [14.2, 47, 3, 7], doors: [[72, 46, 68], [130, 46, 58]], handles: [[75, 50.5]] },
    wagon:       { head: [182, 54, 8, 3.6], tail: [10.2, 45, 3, 8], doors: [[102, 45, 68], [148, 45, 57], [64, 45, 57]], handles: [[105, 49.5], [67, 49.5]] },
    suv:         { head: [182, 45, 8, 4.2], tail: [10.2, 36, 3, 9], doors: [[104, 37, 66], [149, 37, 53], [66, 37, 53]], handles: [[107, 41.5], [69, 41.5]] },
    pickup:      { head: [182, 46, 8, 4.2], tail: [8.2, 46, 3, 8], doors: [[92, 39, 66], [146, 39, 53]], handles: [[95, 43.5]] },
    van:         { head: [182, 47, 8, 4.2], tail: [10.2, 30, 3, 12], doors: [[100.5, 39, 66], [159, 39, 54]], handles: [[103.5, 43.5]] },
    convertible: { head: [182, 55, 8, 3.6], tail: [10.4, 56, 5, 3.6], doors: [[92, 51, 68], [127, 51, 58]], handles: [[95, 55]] },
    car:         { head: [182, 54, 8, 3.6], tail: [10.4, 54, 5, 3.6], doors: [[100, 47, 68], [146, 47, 57]], handles: [[103, 51.5]] },
  };
  const BODY_NAME = { sedan: 'Sedan', coupe: 'Coupe', hatchback: 'Hatchback', wagon: 'Wagon', suv: 'SUV', pickup: 'Pickup', van: 'Van', convertible: 'Convertible', car: '' };
  const colourName = c => String(c || '').replace(/[\[\]]/g, '').replace(/^field-/, '').trim().replace(/\b\w/g, x => x.toUpperCase());

  function wheelSvg(w, o) {
    // o: { well, tire, rim, spoke, hub, lip }
    const rr = w.tr * 0.6, n = 5;
    let spokes = '';
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 - Math.PI / 2;
      spokes += `<line x1="${w.cx}" y1="${w.cy}" x2="${(w.cx + Math.cos(a) * rr * 0.92).toFixed(2)}" y2="${(w.cy + Math.sin(a) * rr * 0.92).toFixed(2)}"/>`;
    }
    return `<circle cx="${w.cx}" cy="${w.cy}" r="${w.r}" fill="${o.well}"/>` +
      `<circle cx="${w.cx}" cy="${w.cy}" r="${w.tr}" fill="${o.tire}"/>` +
      `<circle cx="${w.cx}" cy="${w.cy}" r="${rr}" fill="${o.rim}"/>` +
      `<g stroke="${o.spoke}" stroke-width="${(rr * 0.34).toFixed(2)}" stroke-linecap="round">${spokes}</g>` +
      `<circle cx="${w.cx}" cy="${w.cy}" r="${rr}" fill="none" stroke="${o.lip}" stroke-width="0.8"/>` +
      `<circle cx="${w.cx}" cy="${w.cy}" r="${(rr * 0.3).toFixed(2)}" fill="${o.hub}"/>`;
  }

  // Painted car, lit (C and G). Coordinates in the 200x92 drawing space.
  function paintedCar(car, id, o = {}) {
    const g = geo(car.body), d = DETAIL[car.body] || DETAIL.car;
    const known = !!car.paint, P = car.paint || '#FFFFFF';
    const dark = known && lum(P) < 0.3;
    const crease = 0.62;
    const lights = `<rect x="${d.head[0]}" y="${d.head[1]}" width="${d.head[2]}" height="${d.head[3]}" rx="1.6" fill="#FBF8EE"/>` +
      `<rect x="${d.head[0] + 1}" y="${d.head[1] + 0.7}" width="${d.head[2] - 3}" height="1" rx=".5" fill="#fff" opacity=".9"/>` +
      `<rect x="${d.tail[0]}" y="${d.tail[1]}" width="${d.tail[2]}" height="${d.tail[3]}" rx="1.2" fill="#A3191B"/>`;
    const doors = d.doors.map(([x, y1, y2]) => `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#000" stroke-opacity="${dark ? '.55' : '.26'}" stroke-width=".7"/><line x1="${x + 0.7}" y1="${y1}" x2="${x + 0.7}" y2="${y2}" stroke="#fff" stroke-opacity="${dark ? '.16' : '.24'}" stroke-width=".5"/>`).join('');
    const handles = d.handles.map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="1.3" rx=".65" fill="${dark ? '#fff' : '#000'}" fill-opacity="${dark ? '.22' : '.32'}"/>`).join('');
    const wheels = g.wheels.map(w => wheelSvg(w, { well: '#121212', tire: '#1E1E1E', rim: '#2A2C2F', spoke: '#C9CED4', hub: '#8E959D', lip: '#D7DBE0' })).join('');
    const ghost = !known;
    return `<defs>
          <linearGradient id="${id}sh" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="${dark ? '.30' : '.42'}"/>
            <stop offset="${crease - 0.01}" stop-color="#fff" stop-opacity="${dark ? '.10' : '.14'}"/>
            <stop offset="${crease}" stop-color="#000" stop-opacity=".06"/>
            <stop offset=".86" stop-color="#000" stop-opacity=".22"/>
            <stop offset="1" stop-color="#000" stop-opacity=".42"/>
          </linearGradient>
          <linearGradient id="${id}gl" x1="0" y1="0" x2=".35" y2="1">
            <stop offset="0" stop-color="${ghost ? '#DCE3E8' : '#7A8FA2'}"/><stop offset=".55" stop-color="${ghost ? '#C3CDD5' : '#34434F'}"/><stop offset="1" stop-color="${ghost ? '#B5C0C9' : '#1E2830'}"/>
          </linearGradient>
          <linearGradient id="${id}st" x1="0" y1="0" x2="1" y2=".55">
            <stop offset=".30" stop-color="#fff" stop-opacity="0"/><stop offset=".31" stop-color="#fff" stop-opacity=".30"/>
            <stop offset=".39" stop-color="#fff" stop-opacity=".30"/><stop offset=".40" stop-color="#fff" stop-opacity="0"/>
            <stop offset=".46" stop-color="#fff" stop-opacity="0"/><stop offset=".47" stop-color="#fff" stop-opacity=".14"/>
            <stop offset=".50" stop-color="#fff" stop-opacity=".14"/><stop offset=".51" stop-color="#fff" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="${id}cs" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity="${o.shadow || '.50'}"/><stop offset=".6" stop-color="#000" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
          <clipPath id="${id}cl"><path d="${g.body}"/></clipPath>
        </defs>
        <ellipse cx="100" cy="${g.ground}" rx="98" ry="6.5" fill="url(#${id}cs)"/>
        ${ghost
          ? `<path d="${g.body}" fill="#fff" fill-opacity=".62" stroke="#7E7C76" stroke-width=".8" stroke-linejoin="round"/>`
          : `<path d="${g.body}" fill="${P}"/><path d="${g.body}" fill="url(#${id}sh)"/>${o.tint ? `<path d="${g.body}" fill="${o.tint}" fill-opacity=".16"/>` : ''}`}
        ${ghost ? '' : `<g clip-path="url(#${id}cl)">${doors}${handles}${lights}</g>`}
        ${o.rim ? `<path d="${g.body}" fill="none" stroke="${o.rim}" stroke-opacity=".75" stroke-width=".9" clip-path="url(#${id}cl)" transform="translate(-.5 -.6)"/>` : ''}
        ${g.line ? `<path d="${g.line}" fill="none" stroke="#000" stroke-opacity=".3" stroke-width=".8"/>` : ''}
        <path d="${g.glass}" fill="url(#${id}gl)" ${ghost ? '' : `stroke="#fff" stroke-opacity="${dark ? '.30' : '.0'}" stroke-width=".5"`}/>
        <path d="${g.glass}" fill="url(#${id}st)"/>
        ${wheels}`;
  }

  // ---------- C: Studio ----------
  function studio(car) {
    const id = 'mkc' + (uid++);
    return `<div class="mk-c">
      <svg class="mk-car" viewBox="0 0 200 92" aria-hidden="true">${paintedCar(car, id)}</svg>
      ${car.paint ? '' : '<span class="mk-note">Color not listed</span>'}
    </div>`;
  }

  // ---------- D: Blueprint ----------
  function blueprint(car) {
    const g = geo(car.body), body = BODY_NAME[car.body] || 'Car';
    const W = g.wheels;
    const wheels = W.map(w => `<circle cx="${w.cx}" cy="${w.cy}" r="${w.r}" stroke-dasharray="1.6 1.4" stroke-opacity=".55"/>` +
      `<circle cx="${w.cx}" cy="${w.cy}" r="${w.tr}"/>` +
      `<circle cx="${w.cx}" cy="${w.cy}" r="${(w.tr * 0.6).toFixed(2)}" stroke-opacity=".8"/>` +
      `<path d="M${w.cx - w.tr - 3} ${w.cy}H${w.cx + w.tr + 3}M${w.cx} ${w.cy - w.tr - 3}V${w.cy + w.tr + 3}" stroke-width=".45" stroke-opacity=".7"/>`).join('');
    const dy = g.ground + 6.5, a = W[0].cx, b = W[W.length - 1].cx;
    const dim = `<path d="M${a} ${g.ground + 1.5}V${dy + 2}M${b} ${g.ground + 1.5}V${dy + 2}" stroke-width=".45" stroke-opacity=".7"/>` +
      `<path d="M${a} ${dy}H${b}" stroke-width=".55"/>` +
      `<path d="M${a + 4} ${dy - 1.6}L${a} ${dy}L${a + 4} ${dy + 1.6}M${b - 4} ${dy - 1.6}L${b} ${dy}L${b - 4} ${dy + 1.6}" stroke-width=".55"/>`;
    const known = !!car.paint;
    return `<div class="mk-d">
      <svg class="mk-car" viewBox="0 0 200 100" aria-hidden="true">
        <g fill="none" stroke="#EAF3FF" stroke-linejoin="round" stroke-linecap="round">
          <path d="M2 ${g.ground}H198" stroke-width=".45" stroke-dasharray="3 2" stroke-opacity=".55"/>
          <path d="${g.body}" stroke-width="1.15" fill="#fff" fill-opacity=".06"/>
          <path d="${g.glass}" stroke-width=".75" stroke-opacity=".85" fill="#fff" fill-opacity=".07"/>
          ${g.line ? `<path d="${g.line}" stroke-width=".7"/>` : ''}
          ${(() => { const d = DETAIL[car.body] || DETAIL.car;
            return d.doors.map(([x, y1, y2]) => `<path d="M${x} ${y1}V${y2}" stroke-width=".5" stroke-opacity=".75"/>`).join('') +
              d.handles.map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="1.3" rx=".65" stroke-width=".45"/>`).join('') +
              `<rect x="${d.head[0]}" y="${d.head[1]}" width="${d.head[2] - 1}" height="${d.head[3]}" rx="1.4" stroke-width=".5"/>` +
              `<rect x="${d.tail[0] + 0.6}" y="${d.tail[1]}" width="${d.tail[2] - 0.6}" height="${d.tail[3]}" rx="1" stroke-width=".5"/>`; })()}
          ${wheels}${dim}
        </g>
      </svg>
      <div class="mk-tb"><span>${esc(body || 'Car')}</span>${known ? `<span><i style="background:${car.paint}"></i>${esc(colourName(car.color))}</span>` : ''}</div>
    </div>`;
  }

  // ---------- E: Trunk badge ----------
  function badge(car) {
    const known = !!car.paint, P = car.paint;
    const light = known && lum(P) > 0.62;
    const name = String(car.model || '');
    const n = name.length, L = n > 14 ? ' l5' : n > 11 ? ' l4' : n > 8 ? ' l3' : n > 5 ? ' l2' : '';
    return `<div class="mk-e${known ? '' : ' mk-e-unk'}${light ? ' mk-e-light' : ''}" style="${known ? `--p:${P};` : ''}">
      <div class="mk-e-shut"></div>
      <div class="mk-e-badge"><span class="yr">${esc(car.year)}</span><span class="nm${L}">${esc(name)}</span></div>
      ${known ? '' : '<span class="mk-e-note">Color not listed</span>'}
    </div>`;
  }

  // ---------- F: Halftone print ----------
  function halftone(car) {
    const id = 'mkf' + (uid++), g = geo(car.body), known = !!car.paint;
    const INK = '#1F1E1B', PAPER = '#F3EDDF';
    let base = PAPER, dot = INK;
    if (known) {
      const l = lum(car.paint);
      base = l > 0.85 ? '#FBF9F3' : l < 0.18 ? mix(car.paint, '#ffffff', 0.10) : car.paint;
      dot = l > 0.85 ? '#A9A79F' : l < 0.18 ? '#050505' : mix(car.paint, '#000000', 0.42);
    }
    const bb = g.bb, bands = [[0.00, 0.40, 0.42], [0.40, 0.62, 0.70], [0.62, 0.80, 0.95], [0.80, 1.01, 1.18]];
    const clips = bands.map(([a, b], k) => `<clipPath id="${id}b${k}"><rect x="0" y="${(bb.y + bb.h * a).toFixed(2)}" width="200" height="${(bb.h * (b - a)).toFixed(2)}"/></clipPath>`).join('');
    const pats = bands.map(([, , r], k) => `<pattern id="${id}p${k}" width="2.8" height="2.8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="1.4" cy="1.4" r="${(r * 0.95).toFixed(2)}" fill="${dot}"/></pattern>`).join('');
    const dots = known ? bands.map((_, k) => `<g clip-path="url(#${id}b${k})"><path d="${g.body}" fill="url(#${id}p${k})"/></g>`).join('') : '';
    const wheels = g.wheels.map(w => `<circle cx="${w.cx}" cy="${w.cy}" r="${w.r}" fill="${PAPER}"/><circle cx="${w.cx}" cy="${w.cy}" r="${w.tr}" fill="${INK}"/><circle cx="${w.cx}" cy="${w.cy}" r="${(w.tr * 0.56).toFixed(2)}" fill="${PAPER}" stroke="${INK}" stroke-width=".6"/><circle cx="${w.cx}" cy="${w.cy}" r="${(w.tr * 0.2).toFixed(2)}" fill="${INK}"/>`).join('');
    const body = BODY_NAME[car.body] || 'Car';
    const cap = known ? `${body} · ${colourName(car.color)}` : body;
    return `<div class="mk-f">
      <svg class="mk-car" viewBox="0 0 200 92" aria-hidden="true">
        <defs>${clips}${pats}
          <pattern id="${id}sd" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="1.2" cy="1.2" r=".62" fill="${INK}"/></pattern>
          <clipPath id="${id}gc"><path d="${g.glass}"/></clipPath>
        </defs>
        <ellipse cx="100" cy="${g.ground + 0.5}" rx="90" ry="3.4" fill="url(#${id}sd)" opacity=".8"/>
        <path d="${g.body}" fill="${base}"/>
        ${dots}
        <path d="${g.glass}" fill="${INK}" fill-opacity=".9"/>
        <g clip-path="url(#${id}gc)"><path d="M${g.gb.x + g.gb.w * 0.55} ${g.gb.y - 2}l6 0l-14 ${g.gb.h + 4}l-6 0z" fill="${PAPER}" opacity=".85"/></g>
        <path d="${g.body}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
        ${g.line ? `<path d="${g.line}" fill="none" stroke="${INK}" stroke-width=".8"/>` : ''}
        ${wheels}
      </svg>
      <span class="mk-f-cap">${esc(cap)}</span>
    </div>`;
  }

  // ---------- G: Sunset lot ----------
  const SKIES = [
    { stops: [['0', '#1A2350'], ['.34', '#47397A'], ['.62', '#C25B6B'], ['.80', '#F1975C'], ['.86', '#F8C27A']], sun: '#FFD9A0', rim: '#FFC08A', glass: '#E98F66' },
    { stops: [['0', '#2B4374'], ['.38', '#7B7EB6'], ['.66', '#E3A2A9'], ['.80', '#F6CBA5'], ['.86', '#FBE2BC']], sun: '#FFF4DA', rim: '#FFE4C2', glass: '#EBB9A6' },
    { stops: [['0', '#04071A'], ['.45', '#0D1736'], ['.75', '#22345C'], ['.86', '#3A4E79']], sun: '#EEF2FA', rim: '#A9BEE3', glass: '#2C416D', night: true },
    { stops: [['0', '#3874B8'], ['.45', '#74A4D6'], ['.75', '#BCD5EC'], ['.86', '#E3EDF6']], sun: '#FFFFFF', rim: '#FFFFFF', glass: '#AFC9E4' },
  ];
  function sunset(car, key) {
    const id = 'mkg' + (uid++), g = geo(car.body), h = hash(key || car.model + car.year);
    const S = SKIES[h % SKIES.length], H = 156;  // horizon y in a 300x200 scene
    const s = 1.06, tx = 150 - 100.5 * s, ty = H - g.ground * s;
    const sunX = 40 + (h >> 3) % 220, sunR = S.night ? 9 : 24;
    let stars = '';
    if (S.night) for (let k = 0; k < 26; k++) { const v = hash(h + ':' + k); stars += `<circle cx="${v % 300}" cy="${(v >> 9) % 110}" r="${((v >> 17) % 3) * 0.35 + 0.45}" fill="#fff" opacity="${0.35 + ((v >> 20) % 5) / 10}"/>`; }
    const known = !!car.paint;
    const sil = g.wheels.map(w => `<circle cx="${w.cx}" cy="${w.cy}" r="${w.r}" fill="#0B0908"/><circle cx="${w.cx}" cy="${w.cy}" r="${w.tr}" fill="#100E0C"/><circle cx="${w.cx}" cy="${w.cy}" r="${(w.tr * 0.55).toFixed(2)}" fill="#25211D"/>`).join('');
    const carSvg = known
      ? paintedCar(car, id + 'c', { tint: lum(car.paint) > 0.3 ? S.rim : '', rim: S.rim, shadow: '.65' })
      : `<path d="${g.body}" fill="${S.rim}" stroke="${S.rim}" stroke-width="1.6" opacity=".85"/>
         <path d="${g.body}" fill="#0F0D0B" transform="translate(.7 1.1)"/>
         <path d="${g.glass}" fill="${S.glass}" opacity=".92" transform="translate(.7 1.1)"/>
         <g transform="translate(.7 1.1)">${sil}</g>`;
    return `<div class="mk-g">
      <svg class="mk-scene" viewBox="0 0 300 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
          <linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="${H}" gradientUnits="userSpaceOnUse">${S.stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
          <radialGradient id="${id}sun"><stop offset="0" stop-color="${S.sun}"/><stop offset=".45" stop-color="${S.sun}" stop-opacity=".95"/><stop offset=".55" stop-color="${S.sun}" stop-opacity=".35"/><stop offset="1" stop-color="${S.sun}" stop-opacity="0"/></radialGradient>
          <linearGradient id="${id}gr" x1="0" y1="${H}" x2="0" y2="200" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2A221C"/><stop offset="1" stop-color="#110E0B"/></linearGradient>
        </defs>
        <rect width="300" height="${H}" fill="url(#${id}sky)"/>
        ${stars}
        <circle cx="${sunX}" cy="${H - (S.night ? 70 : 14)}" r="${sunR * 1.9}" fill="url(#${id}sun)"/>
        <rect y="${H}" width="300" height="${200 - H}" fill="url(#${id}gr)"/>
        <rect y="${H - 0.6}" width="300" height="1.2" fill="${S.rim}" opacity=".25"/>
        <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s})">${carSvg}</g>
      </svg>
      ${known ? `<span class="mk-chip mk-chip-dark"><i style="background:${car.paint}"></i>${esc(colourName(car.color))}</span>` : ''}
    </div>`;
  }

  // ---------- A: Windshield marker (from the first set) ----------
  function windshield(car) {
    const L = String(car.model).length > 12 ? ' l3' : String(car.model).length > 8 ? ' l2' : '';
    const colour = colourName(car.color);
    return `<div class="mk-ws"><div class="t"><div class="y">${esc(car.year)}${car.paint ? `<i style="background:${car.paint}"></i><b>${esc(colour)}</b>` : ''}</div><div class="m${L}">${esc(car.model)}</div></div></div>`;
  }
  // ---------- B: Paint field + big name (from the first set) ----------
  function paintField(car) {
    const bg = car.paint || '#D9D5CA', fg = lum(bg) > 0.6 ? '#1C1C1A' : '#FFFFFF';
    const L = String(car.model).length > 12 ? ' l3' : String(car.model).length > 8 ? ' l2' : '';
    const chip = [car.paint ? colourName(car.color) : '', BODY_NAME[car.body] || ''].filter(Boolean).join(' · ');
    return `<div class="mk-pc" style="--pc-bg:${bg};--pc-fg:${fg}"><div class="m${L}"><span class="y">${esc(car.year)}</span>${esc(car.model)}</div>${chip ? `<div class="meta">${esc(chip)}</div>` : ''}</div>`;
  }

  const CSS = `
.mk-ws, .mk-pc, .mk-c, .mk-d, .mk-e, .mk-f, .mk-g { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; }
.mk-car { position: absolute; left: 6%; width: 88%; bottom: 7%; height: auto; overflow: visible; }
.mk-chip { position: absolute; left: 8px; bottom: 4px; display: inline-flex; align-items: center; gap: 5px; max-width: calc(100% - 16px);
  font: 600 10px/1.2 Inter, system-ui, sans-serif; color: #2A2A27; background: rgba(255,255,255,.78); padding: 2px 7px 2px 5px; border-radius: 999px; box-shadow: 0 0 0 1px rgba(0,0,0,.06); }
.mk-chip i { width: 9px; height: 9px; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 1px rgba(0,0,0,.25); }
.mk-chip-dark { color: #F4F1EA; background: rgba(0,0,0,.42); box-shadow: 0 0 0 1px rgba(255,255,255,.10); }
.mk-chip-dark i { box-shadow: 0 0 0 1px rgba(255,255,255,.55); }
/* C studio */
.mk-c { background: radial-gradient(85% 38% at 50% 88%, rgba(0,0,0,.07), rgba(0,0,0,0) 70%), radial-gradient(140% 110% at 50% 0%, #FFFFFF 0%, #F1F0EB 48%, #D9D7CF 100%); }
.mk-c .mk-car { bottom: 15%; left: 4%; width: 92%; }
.mk-note { position: absolute; left: 9px; bottom: 3px; font: 600 9.5px/1.2 Inter, system-ui, sans-serif; color: #5E5D58; }
/* D blueprint */
.mk-d { background-color: #123F6E; background-image:
  linear-gradient(rgba(255,255,255,.13) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.13) 1px, transparent 1px),
  linear-gradient(rgba(255,255,255,.055) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.055) 1px, transparent 1px),
  radial-gradient(120% 100% at 50% 20%, #1B568F 0%, #113B68 60%, #0B2B50 100%);
  background-size: 28px 28px, 28px 28px, 7px 7px, 7px 7px, 100% 100%; background-position: -1px -1px, -1px -1px, -1px -1px, -1px -1px, 0 0; }
.mk-d .mk-car { bottom: 21%; left: 8%; width: 84%; }
.mk-d .mk-tb { position: absolute; right: 7px; bottom: 5px; display: flex; border: 1px solid rgba(234,243,255,.75);
  font: 600 9px/1 ui-monospace, 'SF Mono', Menlo, monospace; letter-spacing: .08em; text-transform: uppercase; color: #EAF3FF; background: rgba(11,43,80,.65); }
.mk-d .mk-tb span { display: inline-flex; align-items: center; gap: 4px; padding: 3px 5px; }
.mk-d .mk-tb span + span { border-left: 1px solid rgba(234,243,255,.75); }
.mk-d .mk-tb i { width: 8px; height: 8px; flex: none; box-shadow: 0 0 0 1px rgba(234,243,255,.8); }
/* E trunk badge */
.mk-e { --p: #3A3D42; background:
  linear-gradient(168deg, rgba(255,255,255,.34) 0%, rgba(255,255,255,.12) 30%, rgba(255,255,255,0) 31%),
  radial-gradient(90% 70% at 18% 0%, rgba(255,255,255,.22), rgba(255,255,255,0) 62%),
  linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,.28) 100%), var(--p); }
.mk-e-unk { background:
  linear-gradient(168deg, rgba(255,255,255,.30) 0%, rgba(255,255,255,.08) 30%, rgba(255,255,255,0) 31%),
  repeating-linear-gradient(90deg, rgba(255,255,255,.10) 0 1px, rgba(0,0,0,.05) 1px 2px, rgba(255,255,255,0) 2px 3px),
  linear-gradient(180deg, #C9CDD2 0%, #AEB3B9 100%); }
.mk-e-shut { position: absolute; left: -45%; right: -45%; top: -262%; height: 300%; border-radius: 50%;
  border-bottom: 1.5px solid rgba(0,0,0,.42); box-shadow: 0 1.5px 0 rgba(255,255,255,.20); }
.mk-e-badge { position: absolute; left: 8px; right: 8px; top: 39%; text-align: center; }
.mk-e-badge .yr { display: block; margin-bottom: 4px; font: 700 9.5px/1 Inter, system-ui, sans-serif; letter-spacing: .34em; text-indent: .34em; color: rgba(255,255,255,.72); }
.mk-e-badge .nm { display: inline-block; padding: 0 .06em; font: italic 800 31px/1.05 Inter, system-ui, sans-serif; letter-spacing: .01em; white-space: nowrap;
  background: linear-gradient(180deg, #FFFFFF 0%, #E6E9ED 36%, #858D97 50%, #F4F6F8 57%, #B7BDC4 100%); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 1px 0 rgba(0,0,0,.65)) drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
.mk-e-badge .nm.l2 { font-size: 26px; } .mk-e-badge .nm.l3 { font-size: 21px; } .mk-e-badge .nm.l4 { font-size: 17px; } .mk-e-badge .nm.l5 { font-size: 15px; white-space: normal; overflow-wrap: anywhere; }
.mk-e-light .mk-e-badge .yr, .mk-e-unk .mk-e-badge .yr { color: rgba(0,0,0,.55); }
.mk-e-light .mk-e-badge .nm, .mk-e-unk .mk-e-badge .nm { background-image: linear-gradient(180deg, #A9B0B8 0%, #5E666F 42%, #24282D 50%, #9AA2AB 58%, #4D545C 100%);
  filter: drop-shadow(0 1px 0 rgba(255,255,255,.9)) drop-shadow(0 -1px 0 rgba(0,0,0,.25)); }
.mk-e-note { position: absolute; left: 8px; bottom: 6px; font: 600 9.5px/1.2 Inter, system-ui, sans-serif; color: rgba(0,0,0,.55); }
/* F halftone print */
.mk-f { background: radial-gradient(120% 100% at 50% 40%, #F6F1E5 0%, #EFE8D8 100%); box-shadow: inset 0 0 0 6px #F3EDDF, inset 0 0 0 7px rgba(31,30,27,.30); }
.mk-f .mk-car { bottom: 19%; left: 6%; width: 88%; }
.mk-f-cap { position: absolute; left: 12px; bottom: 10px; font: 700 9px/1 ui-monospace, 'SF Mono', Menlo, monospace; letter-spacing: .12em; text-transform: uppercase; color: #1F1E1B; }
/* G sunset lot */
.mk-g .mk-scene { position: absolute; inset: 0; width: 100%; height: 100%; }
/* A windshield */
.mk-ws { background: radial-gradient(130% 95% at 15% 0%, #41545e 0%, #1f2a30 52%, #11171a 100%); }
.mk-ws::after { content: ''; position: absolute; inset: -30% -20%; pointer-events: none;
  background: linear-gradient(112deg, transparent 36%, rgba(255,255,255,.11) 42%, transparent 50%, transparent 58%, rgba(255,255,255,.06) 62%, transparent 68%); }
.mk-ws .t { position: absolute; left: 9%; right: 6%; bottom: 13px; transform: rotate(-3deg); transform-origin: left bottom;
  font-family: 'Saira Stencil One', ui-monospace, monospace; color: #F4D35E; text-transform: uppercase; line-height: 1; }
.mk-ws .y { font-size: 15px; letter-spacing: .08em; }
.mk-ws .m { font-size: 27px; margin-top: 3px; }
.mk-ws .m.l2 { font-size: 21px; } .mk-ws .m.l3 { font-size: 17px; }
.mk-ws .y i { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin: 0 4px 1px 7px; box-shadow: 0 0 0 1px rgba(255,255,255,.6); }
.mk-ws .y b { font: 600 11px/1 Inter, system-ui, sans-serif; color: #EEF2F4; letter-spacing: .02em; text-transform: none; }
/* B paint field */
.mk-pc { background: var(--pc-bg); }
.mk-pc::after { content: ''; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(135deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,.10) 100%); }
.mk-pc .m { position: absolute; left: 12px; right: 12px; bottom: 30px; font: 800 25px/1.04 Inter, system-ui, sans-serif; color: var(--pc-fg); letter-spacing: -.01em; overflow-wrap: anywhere; }
.mk-pc .m.l2 { font-size: 21px; } .mk-pc .m.l3 { font-size: 18px; }
.mk-pc .y { display: block; font: 700 12px/1.3 ui-monospace, monospace; letter-spacing: .06em; opacity: .8; margin-bottom: 2px; }
.mk-pc .meta { position: absolute; left: 12px; bottom: 10px; font: 600 11px/1.2 Inter, system-ui, sans-serif; color: var(--pc-fg); opacity: .85; }
`;
  const RENDER = { A: windshield, B: paintField, C: studio, D: blueprint, E: badge, F: halftone, G: sunset };
  global.MK = { RENDER, CSS, geo, esc, colourName, BODY_NAME };
})(window);
