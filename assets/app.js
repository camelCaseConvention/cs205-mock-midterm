import { MCQ, WRITTEN, TOTAL_MARKS, DURATION_SECONDS } from './exam-data.js';

const ALL = [...MCQ, ...WRITTEN];
const KEY = 'cs205-mock-midterm-attempt-v2';
const app = document.querySelector('#app');
const blankState = () => ({ status: 'intro', startedAt: null, submittedAt: null, current: 0, answers: {}, flagged: [], rubric: {}, reviewedWritten: [], aiGrades: null });
let state = loadState();
let pendingDialog = null;
let isGrading = false;
let gradingError = '';

function loadState() {
  try {
    const prior = JSON.parse(localStorage.getItem(KEY));
    if (!prior || !['intro','active','submitted'].includes(prior.status)) return blankState();
    return { ...blankState(), ...prior, answers: prior.answers || {}, flagged: prior.flagged || [], rubric: prior.rubric || {}, reviewedWritten: prior.reviewedWritten || [] };
  } catch { return blankState(); }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* The current tab still works if storage is unavailable. */ } }
function escapeHTML(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
function paragraphs(value) { return escapeHTML(value).replace(/\n/g, '<br>'); }
function remainingSeconds(now = Date.now()) { return Math.max(0, Math.ceil((state.startedAt + DURATION_SECONDS * 1000 - now) / 1000)); }
function clock(seconds) { const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60; return [h,m,s].map(x => String(x).padStart(2,'0')).join(':'); }
function answered(q) { const a = state.answers[q.id]; return Array.isArray(a) ? a.length > 0 : typeof a === 'string' && a.trim().length > 0; }
function answerCount() { return ALL.filter(answered).length; }
function exactChoice(q) { const a = state.answers[q.id] || []; return Array.isArray(a) && a.length === q.correct.length && a.every(x => q.correct.includes(x)); }
function mcqScore() { return MCQ.reduce((n,q) => n + (exactChoice(q) ? q.marks : 0), 0); }
function gradeFor(q) { return state.aiGrades?.find(grade => grade.id === q.id); }
function formatMarks(n) { return `${n} ${n === 1 ? 'mark' : 'marks'}`; }

function renderHeader() {
  const active = state.status === 'active';
  const remain = active ? remainingSeconds() : DURATION_SECONDS;
  const label = active ? 'Time remaining' : state.status === 'submitted' ? 'Submitted' : 'Exam duration';
  const display = active ? clock(remain) : state.status === 'submitted' ? 'Complete' : '01:30:00';
  return `<header class="topbar"><div class="top-inner"><div class="brand"><div class="seal" aria-hidden="true">OS</div><div><strong>CS205 Mock Midterm</strong><small>Private practice paper</small></div></div><div class="timer ${active && remain < 300 ? 'critical' : active && remain < 900 ? 'urgent' : ''}" id="timer" role="timer" aria-label="${label}: ${display}"><span class="timer-label">${label}</span><span class="clock" id="clock">${display}</span></div></div></header>`;
}
function renderIntro() {
  return `<main class="wrap"><section class="intro" aria-labelledby="intro-title"><div class="intro-band"></div><div class="intro-body"><p class="eyebrow">Demonstration paper · invented questions</p><h1 id="intro-title">A five-minute demonstration</h1><p class="lede">Invented questions demonstrate the examination interface. Answer them under exam conditions, then check your work.</p><div class="facts"><div class="fact"><strong>05:00</strong><span>countdown</span></div><div class="fact"><strong>${ALL.length}</strong><span>questions</span></div><div class="fact"><strong>${TOTAL_MARKS}</strong><span>total marks</span></div></div><div class="instruction"><p><strong>Format</strong><br>15 invented MCQs and five invented written questions. No source paper is included.</p></div><p>The clock starts when you press Begin and keeps running if you reload this browser. It cannot be paused. Your answers are saved on this device. When time expires, the paper submits automatically.</p><p class="muted small">After submission, MCQs are marked immediately. AI grades the five written answers against the marking criteria and explains lost marks. Your written answers are sent to the grading service. These are practice marks, not official course grades.</p><div class="actions"><button class="btn primary" data-action="start">Begin exam</button></div></div></section></main>`;
}
function renderRail() {
  const n = answerCount();
  const result = state.status === 'submitted';
  const group = (start,end) => ALL.slice(start,end).map((q,index) => {
    const position = start+index;
    const flags = state.flagged.includes(q.id);
    return `<button class="qjump ${state.current === position ? 'active' : ''} ${answered(q) ? 'answered' : ''} ${flags ? 'flagged' : ''}" data-jump="${position}" aria-label="Question ${q.id}${answered(q) ? ', answered' : ''}${flags ? ', marked for review' : ''}" ${state.current === position ? 'aria-current="step"' : ''}>${q.id}</button>`;
  }).join('');
  return `<aside class="rail" id="rail" aria-label="Exam navigation"><h2>${result ? 'Results' : 'Your progress'}</h2>${result ? `<p class="small muted">${state.aiGrades ? 'Written answers graded' : isGrading ? 'Grading written answers…' : 'Written grades pending'}</p><button class="btn secondary" style="width:100%" data-jump="-1">Score summary</button>` : `<p class="small muted">${n} of ${ALL.length} answered · ${state.flagged.length} for review</p><div class="progress-track"><div class="progress-fill" style="width:${Math.round(n / ALL.length * 100)}%"></div></div>`}<div class="group-title">Multiple choice · 40 marks</div><div class="palette">${group(0,15)}</div><div class="group-title">Written · 60 marks</div><div class="palette">${group(15,20)}</div><div class="rail-bottom">${result ? `<p class="small muted">Read the AI feedback for each written answer.</p><button class="btn secondary" data-action="restart">New attempt</button>` : `<button class="btn primary" data-action="submit">Submit paper</button><p class="small muted" style="margin:11px 0 0">You can move between questions at any time.</p>`}</div></aside>`;
}
function renderQuestion(q) {
  const current = state.current;
  const isMCQ = current < 15;
  const answer = state.answers[q.id];
  const body = isMCQ ? `<fieldset class="options"><legend>${q.type === 'multiple' ? 'Select all that apply' : 'Select one answer'}</legend>${q.options.map((option,i) => `<label class="option ${Array.isArray(answer) && answer.includes(i) ? 'selected' : ''}"><input type="${q.type === 'multiple' ? 'checkbox' : 'radio'}" name="question-${q.id}" value="${i}" data-choice="${i}" ${Array.isArray(answer) && answer.includes(i) ? 'checked' : ''}><span>${escapeHTML(option)}</span></label>`).join('')}</fieldset>` : `<label for="written-answer" class="write-label">Your answer</label><textarea id="written-answer" class="answer-box" data-written="${q.id}" spellcheck="true" placeholder="Write your answer here. Use clear steps, calculations, and explicit conclusions where needed.">${escapeHTML(answer || '')}</textarea><p class="write-tip">Your draft saves as you type. You can return to it before submitting.</p>`;
  return `<article class="paper" aria-labelledby="question-title"><div class="paper-head"><div><p class="eyebrow">Question ${q.id} · ${escapeHTML(q.topic)}</p><h2 id="question-title">${isMCQ ? 'Multiple choice' : 'Written response'}</h2></div><span class="marks">${formatMarks(q.marks)}</span></div><div class="question-body"><div class="stem">${paragraphs(q.stem || q.prompt)}</div>${q.code ? `<pre class="code"><code>${escapeHTML(q.code)}</code></pre>` : ''}${body}</div><footer class="paper-footer"><button class="flag" data-action="flag" aria-pressed="${state.flagged.includes(q.id)}">${state.flagged.includes(q.id) ? '◆ Marked for review' : '◇ Mark for review'}</button><div class="nav-actions"><button class="btn secondary" data-action="prev" ${current === 0 ? 'disabled' : ''}>Previous</button>${current === ALL.length - 1 ? '<button class="btn primary" data-action="submit">Submit paper</button>' : '<button class="btn primary" data-action="next">Next</button>'}</div></footer></article>`;
}
function renderResultHome() {
  const writing = state.aiGrades?.reduce((sum,grade)=>sum+grade.score,0);
  const secondsUsed = Math.min(DURATION_SECONDS, Math.max(0,Math.floor((state.submittedAt-state.startedAt)/1000)));
  return `<article class="paper"><div class="paper-head"><div><p class="eyebrow">Submitted · ${state.submittedAt-state.startedAt >= DURATION_SECONDS*1000 ? 'time expired' : 'manual submission'}</p><h2>Your results</h2></div><span class="marks">${Math.floor(secondsUsed/60)} min used</span></div><div class="question-body"><p class="lede">${state.aiGrades ? 'Your written answers have been graded against each criterion. Open a question to see what you earned and what to improve.' : isGrading ? 'AI is grading your five written answers. This may take a moment.' : 'Your MCQs are marked. Grade the written answers to complete your score.'}</p><div class="result-grid"><div class="metric"><strong>${mcqScore()}/40</strong><span>Multiple choice</span></div><div class="metric"><strong>${writing === undefined ? 'Pending' : `${writing}/60`}</strong><span>Written, AI graded</span></div><div class="metric"><strong>${writing === undefined ? 'Pending' : `${mcqScore()+writing}/${TOTAL_MARKS}`}</strong><span>Total score</span></div></div>${gradingError ? `<div class="notice" role="alert">${escapeHTML(gradingError)}</div>` : ''}${!state.aiGrades && !isGrading ? `<button class="btn primary" data-action="grade">Grade written answers</button>` : ''}${state.aiGrades ? '<div class="notice">AI feedback is a practice estimate. Check disputed points against the marking guide or your instructor.</div>' : ''}<div class="actions end-actions"><button class="btn secondary" data-jump="0">Review MCQs</button><button class="btn secondary" data-jump="15">Review written answers</button></div></div></article>`;
}
function renderMCQReview(q) {
  const a = state.answers[q.id] || [];
  const earned = exactChoice(q) ? q.marks : 0;
  return `<article class="paper"><div class="paper-head"><div><p class="eyebrow">Question ${q.id} · ${escapeHTML(q.topic)}</p><h2>${earned === q.marks ? 'Correct' : 'Review answer'}</h2></div><span class="marks">${earned}/${q.marks} marks</span></div><div class="question-body"><div class="stem">${paragraphs(q.stem)}</div>${q.code ? `<pre class="code"><code>${escapeHTML(q.code)}</code></pre>` : ''}<div class="options" aria-label="Answer review">${q.options.map((option,i) => { const correct=q.correct.includes(i), selected=a.includes(i); const cls=correct ? 'correct' : selected ? 'incorrect' : ''; const badge=correct ? 'Correct' : selected ? 'Your choice' : ''; return `<div class="option review-option ${cls}"><span>${escapeHTML(option)}</span>${badge ? `<span class="badge">${badge}</span>` : ''}</div>`; }).join('')}</div>${a.length ? '' : `<p class="muted">You left this question unanswered.</p>`}<div class="explain"><strong>Explanation</strong><p>${escapeHTML(q.explanation)}</p></div></div><footer class="paper-footer"><span class="small muted">${q.type === 'multiple' ? 'Select-all: exact set required' : 'Single answer'}</span><div class="nav-actions"><button class="btn secondary" data-action="prev">Previous</button><button class="btn primary" data-action="next">Next</button></div></footer></article>`;
}
function renderWrittenReview(q) {
  const a = state.answers[q.id] || '';
  const grade = gradeFor(q);
  return `<article class="paper"><div class="paper-head"><div><p class="eyebrow">Question ${q.id} · ${escapeHTML(q.topic)}</p><h2>Written answer feedback</h2></div><span class="marks">${grade ? `${grade.score}/${q.marks}` : `Pending / ${q.marks}`} marks</span></div><div class="question-body"><div class="stem">${paragraphs(q.prompt)}</div><h3 style="margin-top:28px">Your answer</h3><div class="answer-copy">${a.trim() ? escapeHTML(a) : '<em>No answer submitted.</em>'}</div>${grade ? `<div class="feedback"><h3>What you did well</h3><p>${escapeHTML(grade.strengths)}</p><h3>Missing or incorrect</h3><p>${escapeHTML(grade.missing)}</p><h3>How to improve</h3><p>${escapeHTML(grade.improve)}</p></div>` : `<div class="notice">${isGrading ? 'AI marking is in progress.' : escapeHTML(gradingError || 'Written grading is pending. Use the score summary to start or retry.')}</div>`}<div class="rubric"><h3>Marking criteria · ${q.marks} marks</h3>${q.criteria.map((c,i)=> `<div class="criterion"><span>${escapeHTML(c.text)}${grade ? `<small class="reason">${escapeHTML(grade.criteria[i].reason)}</small>` : ''}</span><strong>${grade ? grade.criteria[i].points : '–'} / ${c.points}</strong></div>`).join('')}</div><h3>Model answer</h3><p class="model">${escapeHTML(q.model)}</p></div><footer class="paper-footer"><span class="small muted">${grade ? 'AI practice grade' : 'Grading pending'}</span><div class="nav-actions"><button class="btn secondary" data-action="prev">Previous</button><button class="btn primary" data-action="next" ${state.current === ALL.length-1 ? 'disabled' : ''}>Next</button></div></footer></article>`;
}
function renderDecision() {
  if (!pendingDialog) return '';
  const submitting = pendingDialog === 'submit';
  const unanswered = ALL.length - answerCount();
  const title = submitting ? 'Submit your paper?' : 'Start a new attempt?';
  const detail = submitting
    ? `${unanswered} ${unanswered === 1 ? 'question is' : 'questions are'} unanswered. Submission is final. Your written answers will be sent for AI grading.`
    : 'This will erase the current answers and marking on this device.';
  return `<div class="decision-backdrop"><section class="decision-panel" role="dialog" aria-modal="true" aria-labelledby="decision-title" aria-describedby="decision-detail"><p class="eyebrow">Please confirm</p><h2 id="decision-title">${title}</h2><p id="decision-detail">${detail}</p><div class="actions"><button class="btn secondary" data-action="cancel-dialog">${submitting ? 'Keep working' : 'Cancel'}</button><button class="btn ${submitting ? 'primary' : 'danger'}" data-action="${submitting ? 'confirm-submit' : 'confirm-restart'}">${submitting ? 'Submit and see results' : 'Erase and start over'}</button></div></section></div>`;
}
function render() {
  if (state.status === 'active' && remainingSeconds() <= 0) { submitExam(true); return; }
  app.innerHTML = renderHeader() + (state.status === 'intro' ? renderIntro() : `<main class="wrap exam">${renderRail()}${state.status === 'active' ? renderQuestion(ALL[state.current]) : state.current === -1 ? renderResultHome() : state.current < 15 ? renderMCQReview(ALL[state.current]) : renderWrittenReview(ALL[state.current])}</main>`) + renderDecision();
  tick();
  if (pendingDialog) app.querySelector('[data-action="cancel-dialog"]')?.focus();
}
function tick() {
  if (state.status !== 'active') return;
  const seconds=remainingSeconds();
  if (seconds <= 0) { submitExam(true); return; }
  const timer=document.querySelector('#timer'), display=document.querySelector('#clock');
  if (display) display.textContent=clock(seconds);
  if (timer) { timer.setAttribute('aria-label',`Time remaining: ${clock(seconds)}`); timer.classList.toggle('critical',seconds<300); timer.classList.toggle('urgent',seconds<900 && seconds>=300); }
}
function submitExam(automatic=false) {
  if (state.status !== 'active') return;
  pendingDialog=null;
  state.status='submitted'; state.submittedAt=automatic ? state.startedAt+DURATION_SECONDS*1000 : Date.now(); state.current=-1; save(); render(); window.scrollTo(0,0); gradeSubmitted();
}
async function gradeSubmitted() {
  if (state.status !== 'submitted' || state.aiGrades || isGrading) return;
  const submittedAt = state.submittedAt;
  isGrading = true; gradingError = ''; render();
  try {
    const answers = Object.fromEntries(WRITTEN.map(q => [q.id, String(state.answers[q.id] || '')]));
    const response = await fetch('/api/grade', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers }), cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Grading failed. Try again.');
    if (!Array.isArray(result.grades) || result.grades.length !== WRITTEN.length) throw Error('Incomplete grading result. Try again.');
    if (state.status === 'submitted' && state.submittedAt === submittedAt) { state.aiGrades = result.grades; save(); }
  } catch (error) {
    if (state.status === 'submitted' && state.submittedAt === submittedAt) gradingError = error.message || 'Grading failed. Try again.';
  } finally { isGrading = false; render(); }
}
function navigate(index) {
  if (state.status === 'active' && remainingSeconds() <= 0) { submitExam(true); return; }
  if (index < (state.status === 'submitted' ? -1 : 0) || index >= ALL.length) return;
  state.current=index; save(); render(); window.scrollTo(0,0);
}
app.addEventListener('click', event => {
  const btn=event.target.closest('button');
  if (!btn) return;
  const action=btn.dataset.action;
  if (pendingDialog) {
    if (action === 'cancel-dialog') { pendingDialog=null; render(); return; }
    if (action === 'confirm-submit' && pendingDialog === 'submit') { submitExam(); return; }
    if (action === 'confirm-restart' && pendingDialog === 'restart') { pendingDialog=null; state=blankState(); save(); render(); window.scrollTo(0,0); return; }
    return;
  }
  if (btn.dataset.jump !== undefined) { navigate(Number(btn.dataset.jump)); return; }
  if (action === 'start') { state=blankState(); state.status='active'; state.startedAt=Date.now(); save(); render(); window.scrollTo(0,0); }
  if (action === 'submit' && state.status === 'active') { pendingDialog='submit'; render(); }
  if (action === 'prev') navigate(state.current-1);
  if (action === 'next') navigate(state.current+1);
  if (action === 'flag' && state.status === 'active') { const id=ALL[state.current].id; state.flagged=state.flagged.includes(id) ? state.flagged.filter(x=>x!==id) : [...state.flagged,id]; save(); render(); }
  if (action === 'grade' && state.status === 'submitted') gradeSubmitted();
  if (action === 'restart' && state.status === 'submitted') { pendingDialog='restart'; render(); }
});
app.addEventListener('keydown', event => {
  if (pendingDialog && event.key === 'Escape') { pendingDialog=null; render(); }
});
app.addEventListener('change', event => {
  const t=event.target;
  if (state.status === 'active' && t.dataset.choice !== undefined) {
    const q=ALL[state.current], i=Number(t.dataset.choice);
    if (q.type === 'multiple') { const current=state.answers[q.id]||[]; state.answers[q.id]=t.checked ? [...new Set([...current,i])] : current.filter(x=>x!==i); }
    else state.answers[q.id]=[i];
    save(); render();
  }
});
app.addEventListener('input', event => {
  const t=event.target;
  if (state.status === 'active' && t.dataset.written !== undefined) {
    state.answers[Number(t.dataset.written)]=t.value; save();
    const rail=document.querySelector('#rail'); if (rail) rail.outerHTML=renderRail();
  }
});
render();
if (state.status === 'submitted' && !state.aiGrades) gradeSubmitted();
setInterval(tick,1000);
