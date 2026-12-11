// FireReady evacuation guide: an interactive, step-by-step view of an evacuation plan.
// The plan comes from the server (an approved plan for a verified guide, or the fictional sample).
// This script never calculates or invents a route: it only draws the routes stored in the plan.
// Without JavaScript, the text directions in _evac.html are shown instead.
(function () {
  'use strict';
  const SVGNS = 'http://www.w3.org/2000/svg';
  const W = 100, H = 74;
  const TYPES = {
    exit: { icon: '🚪', name: 'Emergency exits', color: '#1f8a4c' },
    extinguisher: { icon: '🧯', name: 'Fire extinguishers', color: '#c62828' },
    first_aid: { icon: '⛑️', name: 'First-aid kits', color: '#2e7d32' },
    alarm: { icon: '🔔', name: 'Fire alarms', color: '#d84315' },
    stairs: { icon: '🪜', name: 'Stairways', color: '#546e7a' },
    assembly: { icon: '👥', name: 'Assembly area', color: '#1565c0' },
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, attrs, parent) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };

  function contextReminder(text, reminders, k) {
    const t = text.toLowerCase();
    if (/stair|lift|elevator/.test(t)) return 'Use the stairs. Never use a lift (elevator) during a fire.';
    if (/smoke|low/.test(t)) return 'If there is smoke, stay low. The cleaner air is near the floor.';
    if (/door/.test(t)) return 'Before opening a closed door, feel it with the back of your hand. If it is hot, use another way.';
    if (/assembly|wait|counted/.test(t)) return 'Stay at the assembly area so you can be counted. Never go back inside.';
    return reminders.length ? reminders[k % reminders.length] : 'Stay calm and keep moving to the exit.';
  }

  function mount(root, plan, opts) {
    opts = opts || {};
    const reminders = opts.reminders || [];
    const st = { start: null, route: null, k: 0, filter: null };
    const startsWithRoutes = plan.starts.filter(s => plan.routes.some(r => r.start === s.id && r.kind === 'primary'));

    root.innerHTML = `
      <ol class="evac-stages" aria-label="Progress"><li data-s="1">Choose where you are</li><li data-s="2">Follow the steps</li><li data-s="3">Reach the assembly area</li></ol>
      <div class="coach" role="status"><span class="coach-icon" aria-hidden="true">🧭</span><div class="evac-coach"></div></div>
      <div class="evac-starts" role="group" aria-label="Where are you?"></div>
      <div class="evac-grid">
        <div class="evac-mapcol">
          <div class="evac-mapwrap"><svg class="evac-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evacuation plan map${plan.sample ? ' (sample, fictional)' : ''}"></svg></div>
          <div class="evac-legend" role="group" aria-label="Show safety markers"></div>
          <p class="hint evac-legend-info" aria-live="polite">Tap a marker type to find it on the map.</p>
        </div>
        <div class="evac-side">
          <div class="evac-routes"></div>
          <div class="evac-card" aria-live="polite"></div>
          <div class="evac-reminder"></div>
          <ol class="evac-steplist"></ol>
        </div>
      </div>
      <button type="button" class="small-btn evac-alltext">Show all text directions</button>`;

    const $ = s => root.querySelector(s);
    const svg = $('.evac-svg');

    // ----- static drawing: areas, markers, start pins -----
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id: 'evStairs', width: 2, height: 2, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 2, height: 2, fill: '#e8ecee' }, pat); el('line', { x1: 0, y1: 0, x2: 0, y2: 2, stroke: '#b8c4ca', 'stroke-width': 0.8 }, pat);
    const arrow = el('marker', { id: 'evArrow', viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 2.4, markerHeight: 2.4, orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#b4461b' }, arrow);

    const gAreas = el('g', { class: 'ev-areas' }, svg);
    plan.areas.forEach(a => {
      const fill = a.kind === 'outside' ? '#e4f2e3' : a.kind === 'stairs' ? 'url(#evStairs)' : a.kind === 'hall' ? '#f1f4f1' : '#ffffff';
      el('rect', { x: a.x, y: a.y, width: a.w, height: a.h, rx: 0.8, fill, stroke: a.kind === 'outside' ? '#9cc79a' : '#9fb3aa', 'stroke-width': a.kind === 'hall' ? 0.5 : 0.35, 'stroke-dasharray': a.kind === 'outside' ? '1.2 0.8' : 'none' }, gAreas);
      if (a.label) {
        const big = a.kind === 'hall' || a.kind === 'outside';
        const t = el('text', { x: big ? a.x + a.w - 1.2 : a.x + a.w / 2, y: a.y + (big ? 2.6 : a.h / 2 + 0.9), 'font-size': big ? 2.3 : 2.1, 'text-anchor': big ? 'end' : 'middle', fill: big ? '#4f6a61' : '#5d726b', 'font-weight': big ? 700 : 500 }, gAreas);
        t.textContent = a.label;
      }
    });
    const gRoutes = el('g', { class: 'ev-routes' }, svg);
    const gMarkers = el('g', { class: 'ev-markers' }, svg);
    plan.markers.forEach((m, i) => {
      const T = TYPES[m.type];
      const g = el('g', { class: 'ev-marker', 'data-type': m.type, transform: `translate(${m.x} ${m.y})` }, gMarkers);
      el('circle', { r: m.type === 'assembly' ? 3.4 : 2.7, fill: '#fff', stroke: T.color, 'stroke-width': 0.6 }, g);
      const t = el('text', { y: 1.05, 'font-size': m.type === 'assembly' ? 3.4 : 2.9, 'text-anchor': 'middle' }, g); t.textContent = T.icon;
      const tt = el('title', {}, g); tt.textContent = m.label;
    });
    const gPins = el('g', { class: 'ev-pins' }, svg);
    const gYou = el('g', { class: 'ev-you' }, svg);

    // ----- legend -----
    const present = Object.keys(TYPES).filter(t => plan.markers.some(m => m.type === t));
    $('.evac-legend').innerHTML = present.map(t => `<button type="button" class="ev-leg" data-type="${t}"><span aria-hidden="true">${TYPES[t].icon}</span> ${TYPES[t].name} <b>${plan.markers.filter(m => m.type === t).length}</b></button>`).join('');
    $('.evac-legend').addEventListener('click', e => {
      const b = e.target.closest('.ev-leg'); if (!b) return;
      st.filter = st.filter === b.dataset.type ? null : b.dataset.type;
      root.querySelectorAll('.ev-leg').forEach(x => x.classList.toggle('on', x.dataset.type === st.filter));
      gMarkers.querySelectorAll('.ev-marker').forEach(g => { g.classList.toggle('dim', !!st.filter && g.dataset.type !== st.filter); g.classList.toggle('pulse', g.dataset.type === st.filter); });
      $('.evac-legend-info').textContent = st.filter ? `${TYPES[st.filter].name}: ` + plan.markers.filter(m => m.type === st.filter).map(m => m.label).join(' · ') : 'Tap a marker type to find it on the map.';
    });

    // ----- starting points -----
    $('.evac-starts').innerHTML = startsWithRoutes.map((s, i) => `<button type="button" class="ev-start" data-id="${esc(s.id)}"><span class="ev-num">${i + 1}</span> ${esc(s.label)}</button>`).join('');
    startsWithRoutes.forEach((s, i) => {
      const g = el('g', { class: 'ev-pin', 'data-id': s.id, transform: `translate(${s.x} ${s.y})`, tabindex: 0 }, gPins);
      el('circle', { r: 2.3, fill: '#1565c0', stroke: '#fff', 'stroke-width': 0.6 }, g);
      const t = el('text', { y: 0.9, 'font-size': 2.4, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 700 }, g); t.textContent = String(i + 1);
      const tt = el('title', {}, g); tt.textContent = 'Start here: ' + s.label;
    });
    const pick = id => { st.start = id; st.route = plan.routes.find(r => r.start === id && r.kind === 'primary'); st.k = 0; render(); };
    $('.evac-starts').addEventListener('click', e => { const b = e.target.closest('.ev-start'); if (b) pick(b.dataset.id); });
    gPins.addEventListener('click', e => { const g = e.target.closest('.ev-pin'); if (g) pick(g.dataset.id); });
    gPins.addEventListener('keydown', e => { const g = e.target.closest('.ev-pin'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(g.dataset.id); } });

    // ----- route + steps -----
    const routesFor = id => plan.routes.filter(r => r.start === id);
    function drawRoutes() {
      gRoutes.innerHTML = ''; gYou.innerHTML = '';
      if (!st.route) return;
      routesFor(st.start).filter(r => r !== st.route).forEach(r => {
        el('polyline', { points: r.points.map(p => p.join(',')).join(' '), fill: 'none', stroke: '#90a4ae', 'stroke-width': 0.7, 'stroke-dasharray': '1.5 1.2', 'stroke-linejoin': 'round', opacity: 0.8 }, gRoutes);
      });
      const pts = st.route.points, steps = st.route.steps, n = steps.length;
      const from = st.k === 0 ? 0 : steps[Math.min(st.k, n) - 1].point;
      const to = st.k < n ? steps[st.k].point : pts.length - 1;
      const line = (a, b, attrs) => { if (b > a) el('polyline', Object.assign({ points: pts.slice(a, b + 1).map(p => p.join(',')).join(' '), fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, attrs), gRoutes); };
      const alt = st.route.kind === 'alternative', color = alt ? '#1565c0' : '#e2652b';
      line(0, pts.length - 1, { stroke: '#fff', 'stroke-width': 2.6 });
      line(0, pts.length - 1, { stroke: color, 'stroke-width': 1.2, opacity: 0.35 });
      line(0, from, { stroke: alt ? '#0d47a1' : '#b4461b', 'stroke-width': 1.3 });
      if (st.k < n) line(from, to, { stroke: color, 'stroke-width': 1.7, class: 'ev-now', 'marker-end': 'url(#evArrow)' });
      const s = plan.starts.find(x => x.id === st.start);
      const here = st.k >= n ? pts[pts.length - 1] : pts[from];
      const you = el('g', { transform: `translate(${here[0]} ${here[1]})` }, gYou);
      el('circle', { r: 3.6, fill: 'rgba(21,101,192,.18)', class: 'ev-ring' }, you);
      el('circle', { r: 1.6, fill: st.k >= n ? '#1f8a4c' : '#1565c0', stroke: '#fff', 'stroke-width': 0.6 }, you);
      const lbl = el('text', { y: -4.2, 'font-size': 2.4, 'text-anchor': 'middle', 'font-weight': 800, fill: '#0d3c75', stroke: '#fff', 'stroke-width': 0.5, 'paint-order': 'stroke' }, you);
      lbl.textContent = st.k >= n ? 'Arrived' : st.k === 0 ? 'You are here' : 'You';
      // keep the current position visible when the map scrolls sideways on phones
      const wrap = $('.evac-mapwrap');
      if (wrap.scrollWidth > wrap.clientWidth) wrap.scrollTo({ left: Math.max(0, here[0] / W * wrap.scrollWidth - wrap.clientWidth / 2), behavior: 'smooth' });
      void s;
    }

    function render() {
      const n = st.route ? st.route.steps.length : 0;
      const stage = !st.route ? 1 : st.k >= n ? 3 : 2;
      root.querySelectorAll('.evac-stages li').forEach(li => { li.classList.toggle('on', +li.dataset.s === stage); li.classList.toggle('ok', +li.dataset.s < stage); });
      root.querySelectorAll('.ev-start').forEach(b => b.classList.toggle('on', b.dataset.id === st.start));
      gPins.querySelectorAll('.ev-pin').forEach(g => g.classList.toggle('on', g.dataset.id === st.start));
      const coach = $('.evac-coach');
      if (!st.route) {
        coach.innerHTML = '<b>Step 1:</b> Tap where you are: your room or floor. You can also tap a blue number on the map.';
        $('.evac-routes').innerHTML = ''; $('.evac-card').innerHTML = '<p class="hint">Your route and step-by-step directions will appear here.</p>';
        $('.evac-reminder').innerHTML = ''; $('.evac-steplist').innerHTML = '';
        drawRoutes(); return;
      }
      const alt = routesFor(st.start).find(r => r.kind === 'alternative');
      $('.evac-routes').innerHTML = `<div class="ev-switch" role="group" aria-label="Route">
          <button type="button" class="small-btn${st.route.kind === 'primary' ? ' on' : ''}" data-r="primary">Main route</button>
          <button type="button" class="small-btn${st.route.kind === 'alternative' ? ' on' : ''}" data-r="alternative">Main route blocked?</button></div>`;
      const steps = st.route.steps;
      if (st.k >= n) {
        coach.innerHTML = '<b>Done:</b> You reached the assembly area. Practice the alternative route too, so you know both ways out.';
        $('.evac-card').innerHTML = `<div class="ev-arrived"><h3>✅ You reached the assembly area</h3><p>Stay here and wait to be counted by the caretaker. Tell responders if someone may still be inside. <b>Never go back inside.</b></p>
          <div class="gbtns"><button type="button" class="small-btn" data-step="restart">↺ Start again</button>${alt && st.route.kind === 'primary' ? '<button type="button" class="small-btn" data-r="alternative">Practice the alternative route</button>' : ''}<button type="button" class="small-btn" data-step="change">Choose another starting point</button></div></div>`;
      } else {
        coach.innerHTML = `<b>Step 2:</b> Follow the ${st.route.kind === 'primary' ? 'orange main route' : 'blue alternative route'}. Read each direction, then tap <b>Next</b>.`;
        $('.evac-card').innerHTML = `<div class="ev-stepcount">${st.route.kind === 'primary' ? 'Main route' : 'Alternative route'} · Step ${st.k + 1} of ${n}</div>
          <p class="ev-stepnow">${esc(steps[st.k].text)}</p>
          <div class="ev-dots" aria-hidden="true">${steps.map((_, j) => `<span class="${j < st.k ? 'ok' : j === st.k ? 'on' : ''}"></span>`).join('')}</div>
          <div class="gbtns"><button type="button" class="small-btn" data-step="back" ${st.k === 0 ? 'disabled' : ''}>← Back</button>
          ${'speechSynthesis' in window ? '<button type="button" class="small-btn" data-step="say">🔊 Read aloud</button>' : ''}
          <button type="button" class="btn" data-step="next">${st.k === n - 1 ? 'I reached the assembly area' : 'Next →'}</button></div>`;
      }
      const remText = st.k >= n ? 'Never go back inside a burning building. Call 911 once you are safe.' : contextReminder(steps[st.k].text, reminders, st.k);
      $('.evac-reminder').innerHTML = `<div class="tipbox"><b>⚠ Safety reminder:</b> ${esc(remText)}</div>`;
      $('.evac-steplist').innerHTML = steps.map((s, j) => `<li class="${j < st.k ? 'ok' : j === st.k ? 'on' : ''}" data-goto="${j}" role="button" tabindex="0" aria-label="Go to step ${j + 1}: ${esc(s.text)}">${esc(s.text)}</li>`).join('');
      drawRoutes();
    }

    root.addEventListener('click', e => {
      const r = e.target.closest('[data-r]'), sbtn = e.target.closest('[data-step]'), go = e.target.closest('[data-goto]');
      if (r && st.start) {
        const want = r.dataset.r, route = routesFor(st.start).find(x => x.kind === want);
        if (want === 'alternative' && !route) {
          $('.evac-card').innerHTML = `<div class="ev-noalt"><h3>No approved alternative route</h3><p>This plan has no approved second route for this starting point. If the main route is blocked, do not guess a path: use another <b>marked exit</b> only if it is safe, stay low under smoke, and follow the caretaker and responders. Call 911.</p><div class="gbtns"><button type="button" class="small-btn" data-r="primary">Back to the main route</button></div></div>`;
          $('.evac-coach').innerHTML = '<b>Important:</b> FireReady never invents a route. Only routes approved by the building representative are shown.';
          return;
        }
        st.route = route; st.k = 0; render();
        if (want === 'alternative') $('.evac-coach').innerHTML = '<b>Alternative route:</b> use it only if the main route is blocked or unsafe. Follow the blue line step by step.';
        return;
      }
      if (sbtn && st.route) {
        const a = sbtn.dataset.step, n = st.route.steps.length;
        if (a === 'next' && st.k < n) st.k++;
        else if (a === 'back' && st.k > 0) st.k--;
        else if (a === 'restart') st.k = 0;
        else if (a === 'change') { st.start = null; st.route = null; st.k = 0; }
        else if (a === 'say') { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(st.route.steps[st.k].text); u.lang = 'en-PH'; u.rate = 0.9; speechSynthesis.speak(u); } catch (err) { /* text stays on screen */ } return; }
        render();
        const card = $('.evac-card'); if (card && window.innerWidth < 760) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      if (go && st.route) { st.k = +go.dataset.goto; render(); }
    });
    root.addEventListener('keydown', e => {
      const go = e.target.closest && e.target.closest('[data-goto]');
      if (go && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go.click(); }
    });

    const textEl = opts.textEl;
    const allBtn = $('.evac-alltext');
    if (textEl) {
      textEl.hidden = true;
      allBtn.addEventListener('click', () => { textEl.hidden = !textEl.hidden; allBtn.textContent = textEl.hidden ? 'Show all text directions' : 'Hide text directions'; });
    } else allBtn.hidden = true;

    root.hidden = false;
    render();
    return { pick, state: st };
  }

  function mountFromPage() {
    const data = document.getElementById('evacData'), app = document.getElementById('evacApp');
    if (!data || !app) return;
    try {
      const d = JSON.parse(data.textContent);
      if (!d.plan) return;
      mount(app, d.plan, { reminders: d.reminders, textEl: document.getElementById('evacText') });
    } catch (e) { /* keep the text directions visible */ }
  }

  window.FREvac = { mount, mountFromPage, TYPES };
})();
