// FireReady "Fire Readiness Challenge": a guided, game-based version of the knowledge check.
// Flow: intro -> level map -> level briefing -> one question at a time with instant feedback
// -> level results (score, areas to improve, badges) -> retry or next level -> review mode.
// Progress (points, badges, best scores) is kept only in this browser (no names, no accounts).
// Each finished level is scored again by the server and stored as an anonymous attempt.
// If JavaScript is off, the simple one-page form in quiz.html still works.
(function () {
  'use strict';
  const box = document.getElementById('quizGame');
  const fallback = document.getElementById('quizFallback');
  const dataEl = document.getElementById('quizData');
  if (!box || !dataEl) return;
  let DATA;
  try { DATA = JSON.parse(dataEl.textContent); } catch (e) { return; }
  const Q = DATA.questions || [], LEVELS = DATA.levels || [], REMINDERS = DATA.reminders || [];
  if (!Q.length || !LEVELS.length) return;

  const KEY = 'frQuiz.v2';
  const POINTS = 10;
  const BADGES = [
    ...LEVELS.map(l => ({ id: 'level' + l.level, name: l.badge, icon: l.icon, how: `Pass Level ${l.level}: ${l.title}` })),
    { id: 'perfect', name: 'Perfect Score', icon: '🎯', how: 'Get every answer right in a level' },
    { id: 'persist', name: 'Never Give Up', icon: '💪', how: 'Pass a level after retrying it' },
    { id: 'champion', name: 'FireReady Champion', icon: '🏆', how: 'Pass all levels' },
  ];

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = a => { a = a.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  const qsOf = lv => Q.filter(q => q.level === lv);
  const levelInfo = lv => LEVELS.find(l => l.level === lv);

  // ---------- saved progress (this browser only) ----------
  function blank() { return { started: false, levels: {}, badges: [], last: {} }; }
  let S = blank();
  try { const saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved && saved.levels) S = Object.assign(blank(), saved); } catch (e) { /* storage may be blocked */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* progress just won't be remembered */ } };
  const lvState = lv => (S.levels[lv] = S.levels[lv] || { best: 0, bestPoints: 0, passed: false, attempts: 0, failed: false });
  const totalPoints = () => LEVELS.reduce((a, l) => a + (lvState(l.level).bestPoints || 0), 0);
  const passedCount = () => LEVELS.filter(l => lvState(l.level).passed).length;
  const unlocked = lv => lv === LEVELS[0].level || lvState(LEVELS[LEVELS.findIndex(l => l.level === lv) - 1].level).passed;

  // ---------- small UI pieces ----------
  const coach = html => `<div class="coach" role="status"><span class="coach-icon" aria-hidden="true">🧑‍🚒</span><div><b>Coach:</b> ${html}</div></div>`;
  const bar = (pct, label) => `<div class="gprog" aria-label="${esc(label)}"><div class="gbar"><span style="width:${pct}%"></span></div><b>${esc(label)}</b></div>`;
  const hud = () => `<div class="ghud"><span>⭐ <b>${totalPoints()}</b> points</span><span>🏅 <b>${S.badges.length}</b>/${BADGES.length} badges</span><span>✅ <b>${passedCount()}</b>/${LEVELS.length} levels</span></div>`;
  function show(html, focusSel) {
    box.innerHTML = html;
    const f = box.querySelector(focusSel || 'h2');
    if (f) { f.setAttribute('tabindex', '-1'); f.focus({ preventScroll: true }); }
    box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // ---------- 1) intro ----------
  function intro() {
    const cont = S.started;
    show(coach(cont ? 'Welcome back! Your progress is saved on this device. Tap <b>Continue</b>.' : 'Hi! I will guide you step by step. Read how it works, then tap <b>Start the challenge</b>.') +
      `<div class="panel gcard"><div class="gbig" aria-hidden="true">🔥</div><h2>How the challenge works</h2>
       <ol class="ghow">
         <li><b>Pick a level.</b> There are ${LEVELS.length} levels: ${LEVELS.map(l => esc(l.title)).join(', ')}. Each one unlocks the next.</li>
         <li><b>Answer one question at a time.</b> You will see right away if you are correct, and why.</li>
         <li><b>Earn points and badges.</b> ${POINTS} points for every correct answer.</li>
         <li><b>Pass each level.</b> Get at least 75% right. If not, review what you missed and try again. Mistakes are part of learning.</li>
       </ol>
       <div class="gbtns"><button type="button" class="btn" data-a="start">${cont ? 'Continue' : 'Start the challenge'}</button>
       <button type="button" class="btn secondary" data-a="review">Study the lessons first</button></div>
       <p class="hint">No name is asked. Points and badges are saved only on this device.</p></div>`);
  }

  // ---------- 2) level map ----------
  function levelMap() {
    S.started = true; save();
    const next = LEVELS.find(l => !lvState(l.level).passed);
    const msg = next ? `Choose <b>Level ${next.level}: ${esc(next.title)}</b> to continue. Locked levels open when you pass the one before.` : 'You passed every level! Collect your certificate or review the lessons.';
    const cards = LEVELS.map(l => {
      const st = lvState(l.level), open = unlocked(l.level);
      const status = st.passed ? `<span class="tag ok">Passed · best ${st.best}/${l.count}</span>` : !open ? '<span class="tag">🔒 Locked</span>' : st.attempts ? `<span class="tag warn">Not passed yet · best ${st.best}/${l.count}</span>` : '<span class="tag">Not started</span>';
      return `<div class="glevel${open ? '' : ' locked'}${next && next.level === l.level ? ' current' : ''}">
        <div class="glevel-icon" aria-hidden="true">${l.icon}</div>
        <div class="glevel-body"><span class="eyebrow">LEVEL ${l.level}</span><h3>${esc(l.title)}</h3><p>${esc(l.summary)}</p>
        <p class="hint">${l.count} questions · Pass mark ${l.pass_mark}/${l.count} · Badge: ${esc(l.badge)}</p>${status}</div>
        <div class="glevel-actions">${open ? `<button type="button" class="btn" data-a="brief" data-l="${l.level}">${st.passed ? 'Play again' : st.attempts ? 'Retry level' : 'Start level'}</button>` : ''}
        ${st.attempts ? `<button type="button" class="small-btn" data-a="review" data-l="${l.level}">Review</button>` : ''}</div></div>`;
    }).join('');
    show(coach(msg) + hud() + bar(Math.round(passedCount() / LEVELS.length * 100), `${passedCount()} of ${LEVELS.length} levels passed`) +
      `<h2 class="gtitle">Your levels</h2><div class="glevels">${cards}</div>` + badgeShelf() +
      `<div class="gbtns">${passedCount() === LEVELS.length ? '<button type="button" class="btn" data-a="done">View certificate</button>' : ''}
       <button type="button" class="btn secondary" data-a="review">Study notes (all lessons)</button>
       <button type="button" class="small-btn" data-a="reset">Reset my progress</button></div>`);
  }

  function badgeShelf(highlight) {
    return `<div class="panel gbadges"><h3>Badges</h3><div class="badge-row">${BADGES.map(b => {
      const got = S.badges.includes(b.id);
      return `<div class="badge${got ? ' got' : ''}${highlight && highlight.includes(b.id) ? ' new' : ''}" title="${esc(b.how)}"><span aria-hidden="true">${got ? b.icon : '🔒'}</span><b>${esc(b.name)}</b><small>${esc(b.how)}</small></div>`;
    }).join('')}</div></div>`;
  }

  // ---------- 3) level briefing ----------
  function brief(lv) {
    const l = levelInfo(lv);
    show(coach('Read the goal of this level, then tap <b>Begin</b>. Take your time: there is no timer.') +
      `<div class="panel gcard"><div class="gbig" aria-hidden="true">${l.icon}</div><span class="eyebrow">LEVEL ${l.level} OF ${LEVELS.length}</span><h2>${esc(l.title)}</h2><p>${esc(l.summary)}</p>
       <ul class="ghow"><li>${l.count} questions, one at a time.</li><li>Pass mark: <b>${l.pass_mark} of ${l.count}</b> correct.</li>
       <li>After each answer you will see if it is right, and the reason.</li><li>Not passed? Review your mistakes and retry as many times as you need.</li></ul>
       <div class="tipbox"><b>Remember:</b> ${esc(l.reminder)}</div>
       <div class="gbtns"><button type="button" class="btn" data-a="begin" data-l="${lv}">Begin Level ${lv}</button><button type="button" class="small-btn" data-a="map">Back to levels</button></div></div>`);
  }

  // ---------- 4) questions ----------
  let run = null; // { lv, order:[q], i, answers:[{id,choice,correct}], points, streak }
  function begin(lv) { run = { lv, order: shuffle(qsOf(lv)), i: 0, answers: [], points: 0, streak: 0 }; ask(); }

  function ask() {
    const q = run.order[run.i], l = levelInfo(run.lv), n = run.order.length;
    run.choiceOrder = shuffle(q.choices.map((_, k) => k));
    show(coach('Read the question and tap the answer you think is right.') +
      `<div class="ghud"><span>Level ${l.level}: ${esc(l.title)}</span><span>⭐ <b>${run.points}</b> points</span>${run.streak > 1 ? `<span>🔥 ${run.streak} in a row</span>` : ''}</div>` +
      bar(Math.round(run.i / n * 100), `Question ${run.i + 1} of ${n}`) +
      `<div class="panel gq"><span class="eyebrow">${esc(q.topic)}</span><h2>${esc(q.prompt)}</h2>
       <div class="gchoices" role="group" aria-label="Answers">${run.choiceOrder.map((k, pos) => `<button type="button" class="gchoice" data-a="answer" data-k="${k}"><span class="gkey">${'ABC'[pos] || pos + 1}</span><span>${esc(q.choices[k])}</span></button>`).join('')}</div>
       <div id="gfeedback"></div></div>`);
  }

  function answer(k) {
    const q = run.order[run.i];
    if (run.answers.length > run.i) return; // already answered
    const right = k === q.correct;
    run.answers.push({ id: q.id, choice: k, correct: right });
    if (right) { run.points += POINTS; run.streak++; } else run.streak = 0;
    box.querySelectorAll('.gchoice').forEach(b => {
      const bk = +b.dataset.k; b.disabled = true;
      if (bk === q.correct) b.classList.add('right');
      if (bk === k && !right) b.classList.add('wrong');
    });
    const last = run.i === run.order.length - 1;
    const fb = box.querySelector('#gfeedback');
    fb.innerHTML = right
      ? `<div class="gfb ok" role="alert"><h3>✅ Correct! +${POINTS} points</h3><p>${esc(q.feedback[k] || '')}</p><p><b>Why:</b> ${esc(q.explanation)}</p></div>`
      : `<div class="gfb bad" role="alert"><h3>❌ Not quite.</h3><p><b>Why this answer is wrong:</b> ${esc(q.feedback[k] || '')}</p><p><b>Correct answer:</b> ${esc(q.choices[q.correct])}</p><p><b>Why:</b> ${esc(q.explanation)}</p></div>`;
    fb.insertAdjacentHTML('beforeend', coach(last ? 'That was the last question. Tap <b>See my results</b>.' : 'Read the explanation, then tap <b>Next question</b>.') +
      `<div class="gbtns"><button type="button" class="btn" data-a="next">${last ? 'See my results' : 'Next question →'}</button></div>`);
    const btn = fb.querySelector('[data-a=next]'); if (btn) btn.focus({ preventScroll: true });
    fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function next() {
    if (run.i < run.order.length - 1) { run.i++; ask(); } else finish();
  }

  // ---------- 5) results ----------
  async function finish() {
    const l = levelInfo(run.lv);
    show(coach('Checking your answers…') + `<div class="panel gcard"><h2>Saving your result…</h2></div>`);
    let server = null;
    try {
      const r = await fetch('/knowledge-check/attempt', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': DATA.csrf },
        body: JSON.stringify({ level: run.lv, answers: run.answers.map(a => ({ id: a.id, choice: a.choice })) }),
      });
      if (r.ok) server = await r.json();
    } catch (e) { /* offline: show the local result */ }
    const score = server ? server.score : run.answers.filter(a => a.correct).length;
    const total = run.order.length, passed = server ? server.passed : score >= l.pass_mark;
    const st = lvState(run.lv), before = S.badges.slice();
    st.attempts++;
    if (!passed) st.failed = true;
    if (score > st.best) st.best = score;
    if (run.points > st.bestPoints) st.bestPoints = run.points;
    if (passed) {
      if (!st.passed && st.failed) award('persist');
      st.passed = true; award('level' + run.lv);
      if (score === total) award('perfect');
      if (LEVELS.every(x => lvState(x.level).passed)) award('champion');
    }
    S.last[run.lv] = run.answers; save();
    const fresh = S.badges.filter(b => !before.includes(b));
    const wrong = run.answers.filter(a => !a.correct).map(a => Q.find(q => q.id === a.id));
    const right = run.answers.filter(a => a.correct).map(a => Q.find(q => q.id === a.id));
    const nextLv = LEVELS[LEVELS.findIndex(x => x.level === run.lv) + 1];
    const msg = passed
      ? (fresh.length ? `Great job, you passed! You earned ${fresh.length === 1 ? 'a new badge' : fresh.length + ' new badges'}. ` : 'Great job, you passed! ') + (nextLv ? `Tap <b>Next level</b> to continue.` : 'You finished the last level.')
      : `Not yet. You need <b>${l.pass_mark} of ${total}</b>. Read the lessons below for the questions you missed, then tap <b>Retry level</b>. You can do it!`;
    show(coach(msg) +
      `<div class="panel gresult ${passed ? 'pass' : 'fail'}"><span class="eyebrow">LEVEL ${l.level} RESULTS</span>
        <h2>${passed ? '🎉 Level passed!' : '📘 Keep learning'}</h2>
        <div class="gscore"><div><b>${score}/${total}</b><small>correct</small></div><div><b>${Math.round(score / total * 100)}%</b><small>score</small></div><div><b>+${run.points}</b><small>points</small></div><div><b>${passed ? 'Passed' : 'Not yet'}</b><small>pass mark ${l.pass_mark}/${total}</small></div></div>
        ${server ? '<p class="hint">Your anonymous score was saved for the class statistics. No name was stored.</p>' : '<p class="hint">Offline: this result was not saved to the server, but your progress is kept on this device.</p>'}
      </div>` +
      (wrong.length ? `<div class="panel"><h3>Areas to improve</h3><ul class="improve">${wrong.map(q => `<li><b>${esc(q.topic)}:</b> ${esc(q.explanation)}</li>`).join('')}</ul></div>` : '<div class="panel"><h3>Areas to improve</h3><p>None in this level. Every answer was correct! 🎯</p></div>') +
      `<div class="panel"><h3>Your answers</h3><ul class="answers-sum">${run.answers.map(a => { const q = Q.find(x => x.id === a.id); return `<li class="${a.correct ? 'ok' : 'bad'}">${a.correct ? '✔' : '✘'} ${esc(q.prompt)}</li>`; }).join('')}</ul>
       <p class="hint">${right.length} correct · ${wrong.length} incorrect</p></div>` +
      (fresh.length ? badgeShelf(fresh) : '') +
      `<div class="gbtns">${passed && nextLv ? `<button type="button" class="btn" data-a="brief" data-l="${nextLv.level}">Next level: ${esc(nextLv.title)} →</button>` : ''}
        ${passed && !nextLv && passedCount() === LEVELS.length ? '<button type="button" class="btn" data-a="done">View certificate 🏆</button>' : ''}
        ${!passed ? `<button type="button" class="btn" data-a="begin" data-l="${run.lv}">Retry level</button>` : ''}
        <button type="button" class="btn secondary" data-a="review" data-l="${run.lv}">Review answers</button>
        ${passed ? `<button type="button" class="small-btn" data-a="begin" data-l="${run.lv}">Play this level again</button>` : ''}
        <button type="button" class="small-btn" data-a="map">Back to levels</button></div>`);
  }

  function award(id) { if (!S.badges.includes(id)) S.badges.push(id); }

  // ---------- 6) review mode ----------
  function review(lv) {
    const levels = lv ? [levelInfo(lv)] : LEVELS;
    const tabs = `<div class="gtabs" role="tablist">${['all', ...LEVELS.map(l => l.level)].map(t => `<button type="button" role="tab" class="small-btn${(t === 'all' && !lv) || t === lv ? ' on' : ''}" data-a="review" ${t === 'all' ? '' : `data-l="${t}"`}>${t === 'all' ? 'All levels' : 'Level ' + t}</button>`).join('')}</div>`;
    const body = levels.map(l => {
      const last = S.last[l.level] || [];
      return `<div class="panel"><span class="eyebrow">LEVEL ${l.level}</span><h3>${l.icon} ${esc(l.title)}</h3><ol class="review-list">${qsOf(l.level).map(q => {
        const mine = last.find(a => a.id === q.id);
        const tag = mine ? (mine.correct ? '<span class="tag ok">You got this right</span>' : `<span class="tag warn">Your last answer: ${esc(q.choices[mine.choice])}</span>`) : '';
        return `<li class="${mine ? (mine.correct ? 'ok' : 'bad') : ''}"><b>${esc(q.prompt)}</b> ${tag}<br>✔ <b>${esc(q.choices[q.correct])}</b><br><span class="hint">${esc(q.explanation)}</span></li>`;
      }).join('')}</ol><div class="tipbox"><b>Remember:</b> ${esc(l.reminder)}</div></div>`;
    }).join('');
    show(coach('Review mode: read each correct answer and the reason. When you are ready, go back and play.') + tabs + body +
      `<div class="panel"><h3>Key fire-safety reminders</h3><ul class="reminders">${REMINDERS.map(r => `<li>${esc(r)}</li>`).join('')}</ul><p class="hint">For your building's real exits and assembly area, use its approved FireReady guide, posted signs and the caretaker's instructions.</p></div>` +
      `<div class="gbtns"><button type="button" class="btn" data-a="map">Back to levels</button></div>`);
  }

  // ---------- 7) completion ----------
  function done() {
    show(coach('Congratulations! You completed every level. Keep practicing with real drills in your building.') +
      `<div class="panel certificate"><div class="gbig" aria-hidden="true">🏆</div><span class="eyebrow">COMPLETION STATUS: COMPLETED</span><h2>FireReady Champion</h2>
       <p>You passed all ${LEVELS.length} levels of the Fire Readiness Challenge.</p>
       <table class="gtable"><thead><tr><th>Level</th><th>Best score</th><th>Status</th></tr></thead><tbody>${LEVELS.map(l => { const st = lvState(l.level); return `<tr><td>${l.icon} ${esc(l.title)}</td><td>${st.best}/${l.count}</td><td>${st.passed ? '✅ Passed' : '—'}</td></tr>`; }).join('')}</tbody></table>
       <p><b>Total points:</b> ${totalPoints()} · <b>Badges:</b> ${S.badges.length}/${BADGES.length}</p>
       <p class="hint">This is practice for general knowledge. It does not replace fire drills, posted signs or your building's orientation.</p></div>` +
      badgeShelf() +
      `<div class="gbtns"><button type="button" class="btn" data-a="review">Review the lessons</button><button type="button" class="btn secondary" data-a="map">Back to levels</button></div>`);
  }

  // ---------- events ----------
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a, lv = b.dataset.l ? +b.dataset.l : null;
    if (a === 'start' || a === 'map') levelMap();
    else if (a === 'brief') { if (unlocked(lv)) brief(lv); }
    else if (a === 'begin') { if (unlocked(lv)) begin(lv); }
    else if (a === 'answer') answer(+b.dataset.k);
    else if (a === 'next') next();
    else if (a === 'review') review(lv);
    else if (a === 'done') done();
    else if (a === 'reset') { if (window.confirm('Reset your points, badges and level progress on this device?')) { S = blank(); save(); intro(); } }
  });
  box.addEventListener('keydown', e => {
    if (!run || !box.querySelector('.gchoice:not([disabled])')) return;
    const idx = { a: 0, b: 1, c: 2, '1': 0, '2': 1, '3': 2 }[e.key.toLowerCase()];
    const btns = box.querySelectorAll('.gchoice');
    if (idx !== undefined && btns[idx]) btns[idx].click();
  });

  if (fallback) fallback.hidden = true;
  box.hidden = false;
  intro();
})();
