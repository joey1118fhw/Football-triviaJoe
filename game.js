(() => {
  const $ = s => document.querySelector(s);
  const app = $("#app");
  const DAILY_COUNT = 5, LIVES = 3;
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffle = (arr, r) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const build = (q, r) => ({ text: q[0], ans: q[1], opts: shuffle(q.slice(1), r) });

  let mode = "daily";
  let state = {};

  function setMode(m) { mode = m; m === "daily" ? startDaily() : startInfinite(); }

  function shell(inner) {
    app.innerHTML = `
      <div class="tabs">
        <button class="tab ${mode === "daily" ? "on" : ""}" data-m="daily">Daily</button>
        <button class="tab ${mode === "infinite" ? "on" : ""}" data-m="infinite">Infinite</button>
      </div>
      <div class="card">${inner}</div>`;
    app.querySelectorAll(".tab").forEach(b => b.onclick = () => setMode(b.dataset.m));
  }

  // ---------- Daily ----------
  function startDaily() {
    const date = today();
    const r = rng(hash("tmd-" + date));
    const qs = shuffle(window.QUESTIONS, r).slice(0, DAILY_COUNT).map(q => build(q, r));
    const saved = store.get("tmd-daily", null);
    const picks = saved && saved.date === date ? saved.picks : [];
    state = { qs, picks, date, locked: false };
    renderDaily();
  }

  function renderDaily() {
    const { qs, picks } = state;
    if (picks.length >= qs.length) return dailyDone();
    const i = picks.length, q = qs[i];
    const score = picks.filter((p, k) => p === qs[k].ans).length;
    shell(`
      <div class="stats"><span>Question ${i + 1}/${qs.length}</span><span>Score ${score}</span></div>
      <div class="q">${q.text}</div>
      ${q.opts.map(o => `<button class="opt" data-o="${encodeURIComponent(o)}">${o}</button>`).join("")}
      <div id="next"></div>`);
    wireOptions(q, choice => {
      picks.push(choice);
      store.set("tmd-daily", { date: state.date, picks });
      const last = picks.length >= qs.length;
      $("#next").innerHTML = `<button class="btn" id="go">${last ? "See results" : "Next"}</button>`;
      $("#go").onclick = renderDaily;
    });
  }

  function dailyDone() {
    const { qs, picks, date } = state;
    const score = picks.filter((p, k) => p === qs[k].ans).length;
    const grid = picks.map((p, k) => (p === qs[k].ans ? "🟩" : "🟥")).join("");
    shell(`
      <div class="big">${score}/${qs.length}</div>
      <div class="grid">${grid}</div>
      <p class="center">${score === qs.length ? "Perfect drive. Touchdown!" : score >= 3 ? "Solid game." : "Tough one. Come back tomorrow."}</p>
      <button class="btn" id="share">Copy result</button>
      <div class="small">New daily questions every day. Try Infinite mode for more.</div>`);
    $("#share").onclick = async e => {
      const text = `Two-Minute Drill ${date}\n${score}/${qs.length} ${grid}`;
      try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied!"; }
      catch { e.target.textContent = text; }
    };
  }

  // ---------- Infinite ----------
  let pool = [];
  function nextInfinite() {
    if (!pool.length) pool = shuffle(window.QUESTIONS, Math.random);
    return build(pool.pop(), Math.random);
  }

  function startInfinite() {
    state = { streak: 0, lives: LIVES, best: store.get("tmd-best", 0), q: null };
    state.q = nextInfinite();
    renderInfinite();
  }

  function renderInfinite() {
    if (state.lives <= 0) return infiniteOver();
    const q = state.q;
    shell(`
      <div class="stats"><span>Streak ${state.streak}</span><span>Best ${state.best}</span><span>${"❤️".repeat(state.lives)}</span></div>
      <div class="q">${q.text}</div>
      ${q.opts.map(o => `<button class="opt" data-o="${encodeURIComponent(o)}">${o}</button>`).join("")}
      <div id="next"></div>`);
    wireOptions(q, choice => {
      if (choice === q.ans) {
        state.streak++;
        if (state.streak > state.best) { state.best = state.streak; store.set("tmd-best", state.best); }
      } else state.lives--;
      $("#next").innerHTML = `<button class="btn" id="go">${state.lives <= 0 ? "Game over" : "Next"}</button>`;
      $("#go").onclick = () => { state.q = nextInfinite(); renderInfinite(); };
    });
  }

  function infiniteOver() {
    shell(`
      <div class="big">Streak: ${state.streak}</div>
      <p class="center">Best streak: ${state.best}</p>
      <button class="btn" id="again">Play again</button>`);
    $("#again").onclick = startInfinite;
  }

  // ---------- Shared ----------
  function wireOptions(q, onPick) {
    const btns = [...app.querySelectorAll(".opt")];
    btns.forEach(b => b.onclick = () => {
      const choice = decodeURIComponent(b.dataset.o);
      btns.forEach(x => {
        x.disabled = true;
        const v = decodeURIComponent(x.dataset.o);
        if (v === q.ans) x.classList.add("good");
        else if (x === b) x.classList.add("bad");
      });
      onPick(choice);
    });
  }

  setMode("daily");
})();
