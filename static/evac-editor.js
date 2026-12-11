// Admin helper for the evacuation-plan field on the edit page:
// insert the fictional sample, check the plan, and preview exactly what students will see.
// The server checks the plan again when the guide is saved (features.validate_plan).
(function () {
  'use strict';
  const input = document.getElementById('evacPlanInput');
  const dataEl = document.getElementById('evacEditorData');
  const msg = document.getElementById('evacMsg');
  const preview = document.getElementById('evacPreview');
  if (!input || !dataEl || !window.FREvac) return;
  const data = JSON.parse(dataEl.textContent);

  const say = (text, bad) => { msg.textContent = text; msg.className = 'hint ' + (bad ? 'evac-bad' : 'evac-good'); };

  function quickCheck(p) {
    const errs = [];
    if (!p || typeof p !== 'object' || Array.isArray(p)) return ['The plan must be a JSON object'];
    const starts = Array.isArray(p.starts) ? p.starts : [], routes = Array.isArray(p.routes) ? p.routes : [], markers = Array.isArray(p.markers) ? p.markers : [];
    if (!Array.isArray(p.areas)) p.areas = [];
    if (!starts.length) errs.push('Add at least one starting point');
    starts.forEach(s => { if (!routes.some(r => r.start === s.id && r.kind === 'primary')) errs.push(`Starting point "${s.label || s.id}" needs a primary route`); });
    routes.forEach((r, i) => {
      if (!Array.isArray(r.points) || r.points.length < 2) errs.push(`Route ${i + 1} needs at least 2 points`);
      else if (!Array.isArray(r.steps) || !r.steps.length) errs.push(`Route ${i + 1} needs steps`);
      else if (r.steps[r.steps.length - 1].point !== r.points.length - 1) errs.push(`Route ${i + 1}: the last step must end at the last point`);
    });
    if (!markers.some(m => m.type === 'assembly')) errs.push('Add the assembly area marker');
    if (!markers.some(m => m.type === 'exit')) errs.push('Add at least one exit marker');
    return errs;
  }

  function check() {
    const raw = input.value.trim();
    preview.hidden = true; preview.innerHTML = '';
    if (!raw) { say('No evacuation map. Students will see the written guide only.'); return; }
    let p;
    try { p = JSON.parse(raw); } catch (e) { say('This is not valid JSON: ' + e.message, true); return; }
    const errs = quickCheck(p);
    if (errs.length) { say('Fix these first: ' + errs.join('; '), true); return; }
    try {
      window.FREvac.mount(preview, p, { reminders: data.reminders });
      say((p.sample ? 'Looks OK (SAMPLE plan). ' : 'Looks OK. ') + 'This preview is what students will see. The server checks it again when you save.');
    } catch (e) { preview.hidden = true; say('The preview could not be drawn. Check the numbers and lists in the plan.', true); }
  }

  document.getElementById('evacSample').addEventListener('click', () => {
    if (input.value.trim() && !window.confirm('Replace the current plan with the fictional sample?')) return;
    input.value = typeof data.sample === 'string' ? data.sample : JSON.stringify(data.sample, null, 2); check();
  });
  document.getElementById('evacCheck').addEventListener('click', check);
  document.getElementById('evacClear').addEventListener('click', () => {
    if (input.value.trim() && !window.confirm('Remove the evacuation map from this guide? (It is removed when you save.)')) return;
    input.value = ''; check();
  });
  if (input.value.trim()) check();
})();
