// 番茄阅读公网前端
// Vanilla JS + Beer CSS 5.0.4。数据走同源 /api/v1（生产由 Worker 网关
// 注入 token 与限速；前端代码不含 token、不写绝对地址）。
// 安全约定：上游正文/评论一律按纯文本渲染，禁止 innerHTML 注入未转义内容。

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------------- 图标（内联 SVG，同一描边家族） ---------------- */
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  shelf: '<path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3.5 2"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
  back: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  bookmark: '<path d="M6 3h12v18l-6-4.5L6 21z"/>',
  share: '<path d="M12 15V4"/><path d="m7 8 5-5 5 5"/><path d="M5 13v7h14v-7"/>',
  heart: '<path d="M12 20.5C7 16.5 3.5 13.3 3.5 9.6A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.5 2.9c0 3.7-3.5 6.9-8.5 10.9z"/>',
  chevL: '<path d="m14 5-7 7 7 7"/>',
  chevR: '<path d="m10 5 7 7-7 7"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 5-5 3 3 3-3 3 3"/>',
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  type: '<path d="M4 6V4h16v2M12 4v16M9 20h6"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
};
const icon = (name, cls = "") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ""}</svg>`;
function paintIcons(root = document) {
  $$("[data-icon]", root).forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
}

/* ---------------- API 层（同源相对路径） ---------------- */
const GRADS = [
  ["#3b1d5e", "#8e2a4e"], ["#0f2e3d", "#17707a"], ["#5e2b12", "#c96a1e"],
  ["#1d3a1d", "#4e7a2a"], ["#40203a", "#93336b"], ["#14213d", "#2f5aa8"],
  ["#4a1010", "#a83226"], ["#23301f", "#7a8c2f"], ["#2d1b4e", "#5b3ea8"],
  ["#0d3b2e", "#1e8c6e"], ["#54300f", "#b8860b"], ["#33182e", "#7a2a5e"],
];
async function api(path) {
  const res = await fetch(path, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  if (body.code !== 0) throw new Error(body.message || `code ${body.code}`);
  return body;
}
const fmtReads = (n) => {
  const v = +n || 0;
  return v >= 10000 ? `${(v / 10000).toFixed(v >= 1000000 ? 0 : 1)}万` : String(v);
};
// 上游 book_data -> 页面统一形状；grad 按 id 确定性分配（无封面时生成封面用）
function normBook(raw) {
  const id = String(raw?.book_id ?? "");
  const seed = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return {
    id,
    name: raw?.book_name || "未知书名",
    author: raw?.author || "佚名",
    cat: raw?.category || "小说",
    score: raw?.score || "-",
    state: String(raw?.creation_status) === "1" ? "连载中" : "已完结",
    chapters: +raw?.serial_count || 0,
    intro: raw?.abstract || "",
    thumb: raw?.thumb_url || "",
    lastChapter: raw?.last_chapter_title || "",
    reads: fmtReads(raw?.read_count),
    grad: GRADS[seed % GRADS.length],
  };
}
const metaOf = (b) => ({ id: b.id, name: b.name, author: b.author, cat: b.cat, thumb: b.thumb, grad: b.grad, chapters: b.chapters || 0, score: b.score || '-' });
function saveMeta(b) {
  if (!b?.id) return;
  const all = asObject(store.get("fq-meta", {}));
  all[b.id] = metaOf(b);
  store.set("fq-meta", all);
}
const metaById = (id) => {
  const m = asObject(store.get("fq-meta", {}))[id];
  if (m) return { score: "-", state: "", chapters: 0, intro: "", reads: "", lastChapter: "", ...m };
  const seed = [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return { id: String(id), name: "未知书籍", author: "", cat: "小说", thumb: "", grad: GRADS[seed % GRADS.length], score: "-", state: "", chapters: 0, intro: "", reads: "", lastChapter: "" };
};
async function fetchHomepageBooks() {
  const body = await api("/api/v1/recommend/homepage");
  const cell = body.data?.tab_item?.[0]?.cell_data?.[0];
  return asArray(cell?.cell_data).map((c) => c?.book_data?.[0]).filter(Boolean).map(normBook);
}
async function fetchSearchBooks(q) {
  const body = await api(`/api/v1/search?query=${encodeURIComponent(q)}&tab_type=3`);
  const tab = asArray(body.search_tabs).find((t) => String(t.tab_type) === "3");
  return asArray(tab?.data).map((d) => d?.book_data?.[0]).filter(Boolean).map(normBook);
}
const dirCache = new Map();
async function fetchDirectory(bookId) {
  if (!dirCache.has(bookId)) {
    const body = await api(`/api/v1/books/${encodeURIComponent(bookId)}/directory`);
    dirCache.set(bookId, asArray(body.data?.item_data_list));
  }
  return dirCache.get(bookId);
}

/* ---------------- 本地存储 ---------------- */
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 隐私模式等场景下静默降级 */ } },
};
const asArray = (v) => (Array.isArray(v) ? v : []);
const asObject = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const shelf = () => asArray(store.get("fq-shelf", [])).filter((x) => typeof x === "string");
const history = () => asArray(store.get("fq-history", [])).filter((h) => h && typeof h.id === "string");
const progress = () => asObject(store.get("fq-progress", {}));

/* ---------------- 主题 ---------------- */
function themeMode() {
  try { return localStorage.getItem("fq-theme") || "auto"; } catch { return "auto"; }
}
function applyTheme() {
  document.documentElement.classList.remove("fq-pre-dark");
  const mode = themeMode();
  const dark = mode === "dark" ||
    (mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.body.classList.toggle("dark", dark);
  document.body.classList.toggle("light", !dark);
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
function cycleTheme() {
  const cur = themeMode();
  const next = { auto: "light", light: "dark", dark: "auto" }[cur];
  try { localStorage.setItem("fq-theme", next); } catch { /* 忽略 */ }
  applyTheme();
  toast(`外观：${{ auto: "跟随系统", light: "浅色", dark: "深色" }[next]}`);
}
function toast(msg) {
  const el = $("#toast");
  el.innerHTML = "";
  requestAnimationFrame(() => { el.innerHTML = `<span class="max">${esc(msg)}</span>`; });
  window.ui?.("#toast", 2600);
}

/* ---------------- 通用组件 ---------------- */
const cover = (b, badge = "") => {
  // 生成封面体系：按书 id 确定性选版式，同书永远同封面
  const seed = [...String(b.id)].reduce((a, c) => a + c.charCodeAt(0), 0);
  const angle = [155, 120, 180, 135, 165][seed % 5];
  const layout = seed % 4; // 0 竖排右 1 横排上 2 居中框 3 大字水印
  const seal = `<span class="fq-cover-seal">${esc((b.cat || '小说').slice(0, 2))}</span>`;
  const inner = [
    `${seal}<span class="fq-cover-title">${esc(b.name)}</span><span class="fq-cover-author">${esc(b.author)}</span>`,
    `<span class="fq-cover-rule"></span><span class="fq-cover-title">${esc(b.name)}</span><span class="fq-cover-author">${esc(b.author)} 著</span>${seal}`,
    `<span class="fq-cover-frame"></span><span class="fq-cover-title">${esc(b.name)}</span><span class="fq-cover-author">${esc(b.author)}</span>`,
    `<span class="fq-cover-glyph" aria-hidden="true">${esc((b.name || '书')[0])}</span><span class="fq-cover-title">${esc(b.name)}</span><span class="fq-cover-author">${esc(b.author)}</span>`,
  ][layout];
  if (b.thumb) {
    return `
  <span class="fq-cover" aria-hidden="true">${badge}<img src="/img?u=${encodeURIComponent(b.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`;
  }
  return `
  <span class="fq-cover fq-cover-l${layout}" style="background:linear-gradient(${angle}deg,${esc(b.grad[0])},${esc(b.grad[1])})" aria-hidden="true">
    ${badge}${inner}
  </span>`;
};
// 封面虚化作氛围底色；无封面时退回生成渐变
const art = (b) => b.thumb
  ? `--fq-art:url('/img?u=${encodeURIComponent(b.thumb).replace(/'/g, "%27")}')`
  : `--fq-art:linear-gradient(135deg,${esc(b.grad[0])},${esc(b.grad[1])})`;
const bookCard = (b, meta) => `
  <a class="fq-book" href="#/book/${encodeURIComponent(b.id)}">
    ${cover(b)}
    <span class="fq-book-body">
      <span class="fq-book-name">${esc(b.name)}${b.score && b.score !== "-" ? `<span class="fq-book-score">${esc(b.score)}</span>` : ""}</span>
      <span class="fq-book-meta">${esc(meta ?? `${b.author} · ${b.cat}`)}</span>
      <span class="fq-book-intro">${esc((b.intro || "").slice(0, 60))}</span>
      <span class="fq-book-foot">${b.state ? `<span class="fq-tag">${esc(b.state)}</span>` : ""}${b.chapters ? `<span>${esc(b.chapters)} 章</span>` : ""}${b.reads ? `<span>${esc(b.reads)} 在读</span>` : ""}</span>
    </span>
  </a>`;
const emptyState = (msg, btnText, href) => `
  <div class="fq-empty">
    <div class="fq-empty-icon">${icon("shelf")}</div>
    <p>${esc(msg)}</p>
    <a class="button" href="${href}">${esc(btnText)}</a>
  </div>`;

const skeletonGrid = (n = 8) => `<div class="fq-book-grid" aria-hidden="true">
  ${Array.from({ length: n }, () => `<div><div class="fq-skeleton fq-skeleton-cover"></div>
    <div class="fq-skeleton fq-skeleton-line"></div><div class="fq-skeleton fq-skeleton-line" style="inline-size:60%"></div></div>`).join("")}
</div><p class="fq-loading" role="status">载入中…</p>`;
const errorState = (msg) => `<div class="fq-error" role="alert">
  <h2>载入失败</h2><p>${esc(msg || "网络或上游暂时不可用，请稍后重试。")}</p>
  <button class="button" type="button" data-retry>重试</button></div>`;
function bindRetry(fn) { $("[data-retry]")?.addEventListener("click", fn); }

function topbar(html) { $("#topbar").innerHTML = html; paintIcons($("#topbar")); }
function searchBar(value = "") {
  return `<nav>
    <form class="fq-search max" role="search" id="searchForm">
      <div class="field round fill prefix">
        <i>${icon("search")}</i>
        <input type="search" id="searchInput" placeholder="搜索书名 / 作者" aria-label="搜索书名或作者"
          value="${esc(value)}" autocomplete="off" enterkeyhint="search">
      </div>
    </form>
    <button class="fq-cat-btn" type="button" data-go="#/search"><i>${icon("grid")}</i><span>分类</span></button>
  </nav>`;
}
function bindSearch() {
  $$("[data-go]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.go; }));
  const form = $("#searchForm");
  if (!form) return;
  let composing = false;
  $("#searchInput")?.addEventListener("compositionstart", () => { composing = true; });
  $("#searchInput")?.addEventListener("compositionend", () => { composing = false; });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (composing) return;
    const q = $("#searchInput").value.trim();
    location.hash = `#/search?q=${encodeURIComponent(q)}`;
  });
  document.addEventListener("keydown", slashFocus);
}
function slashFocus(e) {
  if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) {
    e.preventDefault(); $("#searchInput")?.focus();
  }
}
function setNav(key) {
  $$("[data-nav]").forEach((a) => {
    const on = a.dataset.nav === key;
    a.classList.toggle("active", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
}

/* ---------------- 页面 ---------------- */
const app = $("#app");
const CHANNELS = ["推荐", "小说", "短篇", "完本", "新书"];
const RANKS = ["推荐榜", "完本榜", "巅峰榜", "新书榜"];

async function pageHome() {
  setNav("home");
  topbar(searchBar());
  const seq = routeSeq;
  const lastHist = history()[0];
  const heroMeta = lastHist ? metaById(lastHist.id) : null;
  app.innerHTML = `<div class="fq-page">
    <div class="fq-home-top"><div id="heroSlot"></div><aside class="fq-hot" id="hotSlot" aria-label="热搜榜"></aside></div>
    <div class="tabs left-align scroll fq-tabs" role="group" aria-label="频道">
      ${CHANNELS.map((c, i) => `<button type="button" aria-pressed="${i === 0}" class="${i === 0 ? "active" : ""}" data-channel="${c}">${c}</button>`).join("")}
      
    </div>
    <section class="fq-rank-card" aria-label="榜单">
      <div class="fq-rank-head">
        <div class="fq-rank-tabs" role="group" aria-label="榜单切换">
          ${RANKS.map((r, i) => `<button type="button" aria-pressed="${i === 0}" data-rank="${r}">${r}</button>`).join("")}
        </div>
        <a class="fq-rank-more" href="#/search">完整榜单 <i>${icon("chevR")}</i></a>
      </div>
      <div class="fq-rank-list" id="rankRow"><p class="fq-loading" role="status">载入中…</p></div>
    </section>
    <section class="fq-section" aria-labelledby="recTitle">
      <div class="fq-section-head"><h2 id="recTitle">为你推荐</h2>
        <button class="transparent" type="button" id="shuffleBtn">换一批</button></div>
      <div class="fq-filters" id="filterRow"></div>
      <div id="recSlot">${skeletonGrid(8)}</div>
    </section>
  </div>`;
  bindSearch();
  const renderHero = (b, isHist) => {
    const prog = progress()[b.id];
    const heroCh = +prog?.chapter || 1;
    const pct = b.chapters ? Math.min(100, Math.round(heroCh / b.chapters * 100)) : 0;
    $("#heroSlot").innerHTML = `
    <a class="fq-hero${isHist ? "" : " fq-hero-featured"}" href="#/read/${encodeURIComponent(b.id)}/${heroCh}"
       style="${art(b)}">
      <span class="fq-hero-cover">${cover(b)}</span>
      <span class="fq-hero-main">
        <span class="fq-hero-kicker">${isHist ? "继续阅读" : "今日主推"}</span>
        <span class="fq-hero-name">${esc(b.name)}</span>
        <span class="fq-hero-meta">${esc(b.author)} · ${esc(b.cat)}${b.score && b.score !== "-" ? ` · ${esc(b.score)} 分` : ""}</span>
        <span class="fq-hero-bar"><span style="inline-size:${pct}%"></span></span>
        <span class="fq-hero-meta">${isHist ? `读到第 ${heroCh} 章${b.chapters ? ` · 共 ${esc(b.chapters)} 章` : ""}` : esc((b.intro || "").slice(0, 28)) + "…"}</span>
      </span>
      <span class="fq-hero-btn">${isHist ? "继续读" : "开始读"}</span>
    </a>`;
  };
  if (heroMeta) renderHero(heroMeta, true);
  // 热搜榜（桌面双栏右侧；失败静默）
  api("/api/v1/search/hot").then((body) => {
    if (seq !== routeSeq) return;
    const cell = asArray(body.data)[0];
    const tags = asArray(cell?.search_tag_data).slice(0, 5);
    if (!tags.length) return;
    $("#hotSlot").innerHTML = `<div class="fq-hot-head"><h2>${esc(cell.cell_name || "热搜榜")}</h2><span>${esc(cell.cell_alias || "")}</span></div>
      <ol class="fq-hot-list">${tags.map((t, i) => `<li><a href="#/search?q=${encodeURIComponent(t.tag_title || "")}"><span class="fq-hot-no${i < 3 ? " fq-hot-top" : ""}">${i + 1}</span><span class="fq-hot-title">${esc(t.tag_title || "")}</span><span class="fq-hot-sub">${esc(t.tag_attached || "")}</span></a></li>`).join("")}</ol>`;
  }).catch(() => {});
  let books = [];
  let recOffset = 8;
  const renderRank = (rot) => {
    const list = [...books.slice(rot), ...books.slice(0, rot)].slice(0, 6);
    $("#rankRow").innerHTML = `<div class="fq-book-grid">${list.map((b, i) => `
      <a class="fq-book" href="#/book/${encodeURIComponent(b.id)}">
        <span class="fq-rank-badge${i < 3 ? " fq-rank-top" : ""}">${i + 1}</span>
        ${cover(b)}
        <span class="fq-book-name">${esc(b.name)}</span>
        <span class="fq-book-meta"><span class="fq-cat">${esc(b.cat)}</span> · ${esc(b.reads)}</span>
      </a>`).join("")}</div>`;
  };
  const renderRec = (list) => {
    $("#recSlot").innerHTML = list.length
      ? `<div class="fq-book-grid">${list.map((b) => bookCard(b, `${b.author} · ${b.score} 分`)).join("")}</div>`
      : emptyState("暂时没有推荐内容。", "刷新", "#/");
  };
  try {
    books = await fetchHomepageBooks();
    if (seq !== routeSeq) return;
    books.forEach(saveMeta);
    if (!heroMeta && books[0]) renderHero(books[0], false);
    const cats = [...new Set(books.map((b) => b.cat))].slice(0, 10);
    $("#filterRow").innerHTML = ["全部", ...cats].map((c, i) =>
      `<button type="button" class="fq-filter-chip" aria-pressed="${i === 0}" data-filter="${esc(c)}">${esc(c)}</button>`).join("");
    $$("[data-filter]").forEach((chip) => chip.addEventListener("click", () => {
      $$("[data-filter]").forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      const f = chip.dataset.filter;
      renderRec(f === "全部" ? books.slice(8, 16) : books.filter((b) => b.cat === f));
    }));
    renderRank(0);
    renderRec(books.slice(8, 16).length ? books.slice(8, 16) : books.slice(0, 8));
  } catch (e) {
    if (seq !== routeSeq) return;
    $("#rankRow").innerHTML = "";
    $("#recSlot").innerHTML = errorState(e.message);
    bindRetry(pageHome);
    return;
  }
  $$("[data-rank]").forEach((chip) => chip.addEventListener("click", () => {
    $$("[data-rank]").forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
    renderRank(RANKS.indexOf(chip.dataset.rank) * 2);
  }));
  $$("[data-channel]").forEach((tab) => tab.addEventListener("click", async () => {
    $$("[data-channel]").forEach((t) => {
      t.classList.toggle("active", t === tab);
      t.setAttribute("aria-pressed", String(t === tab));
    });
    const ch = tab.dataset.channel;
    if (ch === "推荐") { renderRec(books.slice(8, 16)); return; }
    $("#recSlot").innerHTML = skeletonGrid(8);
    try {
      const list = await fetchSearchBooks(ch === "完本" ? "完本小说" : ch);
      if (seq !== routeSeq) return;
      list.forEach(saveMeta);
      renderRec(list.slice(0, 12));
    } catch (e) {
      if (seq !== routeSeq) return;
      $("#recSlot").innerHTML = errorState(e.message);
      bindRetry(pageHome);
    }
  }));
  $("#shuffleBtn").addEventListener("click", () => {
    recOffset = books.length > 8 ? 8 + ((recOffset - 8 + 4) % Math.max(1, books.length - 8)) : 0;
    const list = [...books.slice(recOffset), ...books.slice(0, recOffset)].slice(0, 8);
    renderRec(list);
  });
}

async function pageSearch(q = "") {
  setNav("home");
  topbar(searchBar(q));
  const seq = routeSeq;
  app.innerHTML = `<div class="fq-page">
    ${q ? `<p aria-live="polite">「${esc(q)}」搜索中…</p><div id="searchSlot">${skeletonGrid(8)}</div>` : `
      <section class="fq-section" style="margin-block-start:0.5rem">
        <div class="fq-section-head"><h2>热门搜索</h2></div>
        <div class="fq-hot-row">
          ${["玄幻", "都市", "历史", "完本", "重生", "系统"].map((w) =>
            `<a class="chip" href="#/search?q=${encodeURIComponent(w)}">${w}</a>`).join("")}
        </div>
      </section>`}
  </div>`;
  bindSearch();
  if (!q) {
    if (matchMedia("(min-width: 993px)").matches) $("#searchInput")?.focus();
    return;
  }
  try {
    const results = await fetchSearchBooks(q);
    if (seq !== routeSeq) return;
    results.forEach(saveMeta);
    const head = app.querySelector("p[aria-live]");
    if (head) head.textContent = `「${q}」共 ${results.length} 个结果`;
    $("#searchSlot").innerHTML = results.length
      ? `<div class="fq-book-grid" style="margin-block-start:1rem">${results.map((b) => bookCard(b)).join("")}</div>`
      : emptyState("没有找到相关书籍，换个关键词试试。", "回到首页", "#/");
  } catch (e) {
    if (seq !== routeSeq) return;
    $("#searchSlot").innerHTML = errorState(e.message);
    bindRetry(() => pageSearch(q));
  }
}

async function pageDetail(id) {
  setNav("home");
  const seq = routeSeq;
  topbar(`<nav>
    <button class="transparent circle fq-icon-btn" type="button" aria-label="返回" data-back><i>${icon("back")}</i></button>
    <span class="max"></span>
    <button class="transparent circle fq-icon-btn" type="button" aria-label="分享" id="shareBtn"><i>${icon("share")}</i></button>
  </nav>`);
  $("#shareBtn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); toast("链接已复制"); }
    catch { toast("复制失败，请手动复制地址栏链接"); }
  });
  app.innerHTML = `<div class="fq-page">${skeletonGrid(4)}</div>`;
  let b;
  try {
    const body = await api(`/api/v1/books/${encodeURIComponent(id)}`);
    if (seq !== routeSeq) return;
    b = normBook(body.data);
    saveMeta(b);
  } catch (e) {
    if (seq !== routeSeq) return;
    app.innerHTML = `<div class="fq-page">${errorState(e.message)}</div>`;
    bindRetry(() => pageDetail(id));
    return;
  }
  const inShelf = shelf().includes(b.id);
  const prog = progress()[b.id];
  app.innerHTML = `<div class="fq-page fq-detail-page">
    <div class="fq-detail-head" style="${art(b)}">
      <div class="fq-detail-cover">${cover(b)}</div>
      <div>
        <h1 class="fq-detail-title">${esc(b.name)}</h1>
        <p class="fq-detail-sub">${esc(b.author)}</p>
        <div class="fq-tag-row">
          ${[b.cat, b.state, "免费"].map((t) => `<span class="fq-tag">${esc(t)}</span>`).join("")}
        </div>
        <div class="fq-stat-row">
          <div class="fq-stat"><b>${esc(b.score)}</b><span>评分</span></div>
          <div class="fq-stat"><b>${esc(b.reads)}</b><span>在读</span></div>
          <div class="fq-stat"><b>${esc(b.chapters)}</b><span>章节</span></div>
        </div>
      </div>
    </div>
        <div class="fq-actions">
          <a class="button" href="#/read/${encodeURIComponent(b.id)}/${+prog?.chapter || 1}">${prog ? `继续读 · 第${+prog.chapter || 1}章` : "开始阅读"}</a>
          <button class="${inShelf ? "fill" : "border"}" type="button" id="shelfBtn" aria-pressed="${inShelf}">
            <i>${icon(inShelf ? "check" : "bookmark")}</i><span>${inShelf ? "已在书架" : "加入书架"}</span>
          </button>
        </div>
    <section class="fq-section" aria-labelledby="introTitle">
      <div class="fq-section-head"><h2 id="introTitle">简介</h2></div>
      <div class="fq-intro fq-intro-clamp" id="introBox">${(b.intro || "暂无简介。").split(/\n|\u3000+|\s{2,}/).filter(Boolean).map((t) => `<p>${esc(t.trim())}</p>`).join("")}</div>
      <button class="transparent fq-intro-toggle" type="button" id="introToggle">展开</button>
    </section>
    <section class="fq-section" aria-labelledby="latestTitle">
      <div class="fq-section-head"><h2 id="latestTitle">最新章节</h2>
        <a href="#/book/${encodeURIComponent(b.id)}/directory">全部目录</a></div>
      <ul class="list">
        <li><a href="#/read/${encodeURIComponent(b.id)}/${b.chapters || 1}">
          <div class="max">${esc(b.lastChapter || `第${b.chapters}章`)}</div><i>${icon("chevR")}</i></a></li>
      </ul>
    </section>
    <section class="fq-section" aria-labelledby="relTitle">
      <div class="fq-section-head"><h2 id="relTitle">相关推荐</h2></div>
      <div id="relSlot">${skeletonGrid(6)}</div>
    </section>
  </div>`;
  paintIcons(app);
  $("#introToggle")?.addEventListener("click", (e) => {
    const box = $("#introBox"); const open = box.classList.toggle("fq-intro-open");
    e.target.textContent = open ? "收起" : "展开";
  });
  $("#shelfBtn").addEventListener("click", () => {
    const sh = shelf();
    const has = sh.includes(b.id);
    saveMeta(b);
    store.set("fq-shelf", has ? sh.filter((x) => x !== b.id) : [b.id, ...sh]);
    toast(has ? "已移出书架" : "已加入书架");
    pageDetail(id);
  });
  try {
    const rel = (await fetchSearchBooks(b.cat)).filter((x) => x.id !== b.id).slice(0, 6);
    if (seq !== routeSeq) return;
    rel.forEach(saveMeta);
    $("#relSlot").innerHTML = rel.length
      ? `<div class="fq-book-grid">${rel.map((x) => bookCard(x)).join("")}</div>`
      : `<p style="color:var(--on-surface-variant)">暂无相关推荐。</p>`;
  } catch {
    if (seq !== routeSeq) return;
    const slot = $("#relSlot");
    if (slot) slot.innerHTML = `<p style="color:var(--on-surface-variant)">相关推荐载入失败。</p>`;
  }
}

async function pageDirectory(id) {
  setNav("home");
  const seq = routeSeq;
  const meta = metaById(id);
  const prog = progress()[id];
  const cur = +prog?.chapter || 1;
  topbar(`<nav>
    <button class="transparent circle fq-icon-btn" type="button" aria-label="返回" data-back><i>${icon("back")}</i></button>
    <h5 class="max">目录</h5>
    <button class="transparent" type="button" id="orderBtn" aria-pressed="false">倒序</button>
  </nav>`);
  app.innerHTML = `<div class="fq-page">
    <div class="fq-dir-head">
      <div class="fq-dir-cover">${cover(meta)}</div>
      <div>
        <h1 style="font-size:1.25rem;margin:0">${esc(meta.name)}</h1>
        <p style="color:var(--on-surface-variant);margin-block-start:0.25rem" id="dirProg">载入目录中…</p>
      </div>
    </div>
    <div id="dirSlot"><p class="fq-loading" role="status">载入中…</p></div>
  </div>`;
  let items;
  try {
    items = await fetchDirectory(id);
    if (seq !== routeSeq) return;
  } catch (e) {
    if (seq !== routeSeq) return;
    $("#dirSlot").innerHTML = errorState(e.message);
    bindRetry(() => pageDirectory(id));
    return;
  }
  const total = items.length;
  $("#dirProg").textContent = `已读 ${Math.min(cur, total)} / ${total} 章 · ${total ? (Math.min(cur, total) / total * 100).toFixed(1) : 0}%`;
  const renderList = (desc) => {
    const indexed = items.map((c, i) => ({ ...c, idx: i + 1 }));
    const list = desc ? [...indexed].reverse() : indexed;
    let lastVol = null;
    $("#dirSlot").innerHTML = `<ul class="list fq-chapter-list">${list.map((c) => {
      const vol = !desc && c.volume_name && c.volume_name !== lastVol
        ? `<li class="fq-vol-title" aria-hidden="true">${esc(c.volume_name)}</li>` : "";
      lastVol = c.volume_name;
      return `${vol}<li><a href="#/read/${encodeURIComponent(id)}/${c.idx}" class="${c.idx === cur ? "fq-current" : c.idx < cur ? "fq-read" : ""}"
        ${c.idx === cur ? 'aria-current="true"' : ""}>
        <div class="max">${esc(c.title)}${c.idx === cur ? ' <span class="fq-cur-tag">读到这里</span>' : ""}</div>
        ${c.idx < cur ? `<span>已读</span>` : ""}
      </a></li>`;
    }).join("")}</ul>`;
  };
  renderList(false);
  $("#orderBtn").addEventListener("click", (e) => {
    const desc = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", String(desc));
    e.currentTarget.textContent = desc ? "正序" : "倒序";
    renderList(desc);
  });
}

/* ---------------- 面板（段评/阅读设置） ---------------- */
const panel = $("#panel");
let panelReturnFocus = null;
function openPanel(title, bodyHtml) {
  panelReturnFocus = document.activeElement;
  const wide = matchMedia("(min-width: 993px)").matches;
  panel.className = `fq-panel modal ${wide ? "right medium" : "bottom large"}`;
  panel.setAttribute("aria-label", title);
  panel.innerHTML = `
    ${wide ? "" : '<div class="fq-grabber" aria-hidden="true"></div>'}
    <div class="fq-panel-head">
      <span style="inline-size:3rem"></span>
      <h2>${esc(title)}</h2>
      <button class="transparent circle fq-icon-btn" type="button" aria-label="关闭" data-close-panel>
        <i>${icon("close")}</i></button>
    </div>
    <div class="fq-panel-body">${bodyHtml}</div>`;
  paintIcons(panel);
  $("[data-close-panel]", panel).addEventListener("click", closePanel);
  if (!panel.open) window.ui?.("#panel");
}
function closePanel() {
  if (panel.open) window.ui?.("#panel");
  panelReturnFocus?.focus?.();
  panelReturnFocus = null;
}
async function openComments(ctx, paraIdx, total) {
  openPanel(`${total} 条评论`, `<p class="fq-loading" role="status">载入中…</p>`);
  const body = $(".fq-panel-body", panel);
  let list;
  try {
    const res = await api(`/api/v1/chapters/${encodeURIComponent(ctx.itemId)}/paragraphs/${encodeURIComponent(paraIdx)}/comments?book_id=${encodeURIComponent(ctx.bookId)}&item_version=${encodeURIComponent(ctx.version)}&count=20`);
    list = asArray(res.data?.data_list);
  } catch (e) {
    if (body) body.innerHTML = errorState(e.message);
    $("[data-retry]", panel)?.addEventListener("click", () => openComments(ctx, paraIdx, total));
    return;
  }
  const hues = [12, 160, 210, 280];
  const rows = list.map((it, i) => {
    const c = it?.comment || {};
    const common = c.common || {};
    const content = common.content || {};
    const text = typeof content === "string" ? content : content.text;
    if (!text) return "";
    const base = common.user_info?.base_info || {};
    const name = base.user_name || "匿名读者";
    const avatar = base.user_avatar || "";
    const likes = c.stat?.digg_count ?? 0;
    const replies = c.stat?.reply_count ?? 0;
    const time = common.create_timestamp
      ? new Date(common.create_timestamp * 1000).toLocaleDateString("zh-CN") : "";
    const img = content.image_data_list?.image_data?.[0]?.expand_web_url || "";
    return `
    <div class="fq-comment">
      ${avatar
        ? `<img class="fq-avatar" src="/img?u=${encodeURIComponent(avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer" style="object-fit:cover">`
        : `<span class="fq-avatar" style="background:hsl(${hues[i % 4]} 45% 42%)" aria-hidden="true">${esc(name[0] || "读")}</span>`}
      <div class="fq-comment-main">
        <div class="fq-comment-name">${esc(name)}</div>
        <p class="fq-comment-text">${esc(text)}</p>
        ${img ? `<img class="fq-comment-img" src="/img?u=${encodeURIComponent(img)}" alt="评论配图" loading="lazy" referrerpolicy="no-referrer" style="object-fit:cover">` : ""}
        <div class="fq-comment-foot">
          <time>${esc(time)}</time>
          ${replies ? `<span>${esc(replies)} 条回复</span>` : ""}
          <span class="fq-like"><i>${icon("heart")}</i>${esc(likes)}</span>
        </div>
      </div>
    </div>`;
  }).filter(Boolean);
  if (body) body.innerHTML = rows.length ? rows.join("") : `<p style="color:var(--on-surface-variant)">暂无评论。</p>`;
  paintIcons(panel);
}

const READ_BGS = [
  ["纸黄", "#faf6ee", "#2b2620"], ["纯白", "#ffffff", "#1c1b1f"],
  ["护眼绿", "#e3edda", "#24301f"], ["深灰", "#232323", "#d8d8d8"],
  ["纯黑", "#000000", "#c9c9c9"],
];
function readSettings() {
  const d = { size: 19, lh: 1.85, bg: 0, serif: true };
  const v = asObject(store.get("fq-read-settings", d));
  return {
    size: Math.min(24, Math.max(16, +v.size || d.size)),
    lh: Math.min(2.2, Math.max(1.6, +v.lh || d.lh)),
    bg: READ_BGS[v.bg] ? v.bg : 0,
    serif: v.serif !== false, hideSeg: v.hideSeg === true,
  };
}
function applyReadSettings() {
  const s = readSettings();
  const root = document.documentElement.style;
  root.setProperty("--fq-read-size", `${s.size / 16}rem`);
  root.setProperty("--fq-read-lh", String(s.lh));
  root.setProperty("--fq-read-bg", READ_BGS[s.bg][1]);
  root.setProperty("--fq-read-fg", READ_BGS[s.bg][2]);
  root.setProperty("--fq-font-read", s.serif
    ? '"Songti SC","STSong","SimSun","Noto Serif SC",serif'
    : 'system-ui,"PingFang SC","Microsoft YaHei",sans-serif');
}
function openReadSettings() {
  const s = readSettings();
  openPanel("阅读设置", `
    <div class="fq-set-group"><h3>字号 · <span id="sizeVal">${s.size}</span></h3>
      <div class="slider medium"><input type="range" id="sizeRange" min="16" max="24" step="1"
        value="${s.size}" aria-label="正文字号"><span></span><div class="tooltip"></div></div>
    </div>
    <div class="fq-set-group"><h3>行距 · <span id="lhVal">${s.lh.toFixed(2)}</span></h3>
      <div class="slider medium"><input type="range" id="lhRange" min="1.6" max="2.2" step="0.05"
        value="${s.lh}" aria-label="行距"><span></span><div class="tooltip"></div></div>
    </div>
    <div class="fq-set-group"><h3>背景</h3>
      <div class="fq-bg-row">
        ${READ_BGS.map(([name, bg, fg], i) => `
          <button class="fq-bg-swatch" type="button" data-bg="${i}" aria-pressed="${s.bg === i}"
            aria-label="背景${name}" style="background:${bg};color:${fg}">Aa</button>`).join("")}
      </div>
    </div>
    <div class="fq-set-row">
      <div class="fq-set-label">衬线字体<small>宋体更适合长篇阅读</small></div>
      <label class="switch"><input type="checkbox" id="serifToggle" aria-label="衬线字体" ${s.serif ? "checked" : ""}><span></span></label>
    </div>
    <div class="fq-set-row">
      <div class="fq-set-label">隐藏段评<small>正文不显示段评气泡</small></div>
      <label class="switch"><input type="checkbox" id="segToggle" aria-label="隐藏段评" ${s.hideSeg ? "checked" : ""}><span></span></label>
    </div>`);
  const save = (patch) => { store.set("fq-read-settings", { ...readSettings(), ...patch }); applyReadSettings(); };
  const tip = (input, text) => { const t = input.parentElement.querySelector(".tooltip"); if (t) t.textContent = text; };
  $("#sizeRange").addEventListener("input", (e) => { $("#sizeVal").textContent = e.target.value; tip(e.target, e.target.value); save({ size: +e.target.value }); });
  $("#lhRange").addEventListener("input", (e) => { $("#lhVal").textContent = (+e.target.value).toFixed(2); tip(e.target, (+e.target.value).toFixed(2)); save({ lh: +e.target.value }); });
  $$("[data-bg]").forEach((btn) => btn.addEventListener("click", () => {
    $$("[data-bg]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    save({ bg: +btn.dataset.bg });
  }));
  $("#serifToggle").addEventListener("change", (e) => save({ serif: e.target.checked }));
  $("#segToggle").addEventListener("change", (e) => { save({ hideSeg: e.target.checked });
    document.body.classList.toggle("fq-hide-seg", e.target.checked); });
  window.ui?.();
}

/* ---------------- 阅读器 ---------------- */
let readerKeyHandler = null;
let readerScrollHandler = null;
async function pageReader(id, chapter) {
  setNav("home");
  const seq = routeSeq;
  applyReadSettings();
  document.body.classList.toggle("fq-hide-seg", readSettings().hideSeg);
  topbar("");
  $("#topbar").style.display = "none";
  app.innerHTML = `<article class="fq-reader"><div class="fq-read-col">
    <p class="fq-loading" role="status">载入中…</p></div></article>`;
  let items, meta = metaById(id);
  try {
    items = await fetchDirectory(id);
    if (seq !== routeSeq) return;
    if (!items.length) throw new Error("目录为空");
  } catch (e) {
    if (seq !== routeSeq) return;
    app.innerHTML = `<div class="fq-page">${errorState(e.message)}</div>`;
    bindRetry(() => pageReader(id, chapter));
    return;
  }
  const ch = Math.min(Math.max(1, chapter || 1), items.length);
  const item = items[ch - 1];
  let title = item.title || `第${ch}章`;
  let paras = [];
  let counts = {};
  try {
    const body = await api(`/api/v1/chapters/${encodeURIComponent(item.item_id)}?book_id=${encodeURIComponent(id)}`);
    if (seq !== routeSeq) return;
    title = body.data?.title || title;
    const doc = new DOMParser().parseFromString(body.data?.content || "", "text/html");
    paras = [...doc.querySelectorAll("p")].map((el, i) => ({
      idx: el.getAttribute("idx") ?? String(i),
      text: el.textContent.trim(),
    })).filter((x) => x.text);
  } catch (e) {
    if (seq !== routeSeq) return;
    app.innerHTML = `<div class="fq-page">${errorState(e.message)}</div>`;
    bindRetry(() => pageReader(id, chapter));
    return;
  }
  // 段评计数（失败不挡正文）
  try {
    const rev = await api(`/api/v1/chapters/${encodeURIComponent(item.item_id)}/reviews?item_version=${encodeURIComponent(item.version || "")}`);
    counts = asObject(rev.data?.data);
  } catch { counts = {}; }
  if (seq !== routeSeq) return;

  const prog = progress(); prog[id] = { chapter: ch, at: Date.now() };
  store.set("fq-progress", prog);
  saveMeta(meta);
  const hist = history().filter((h) => h.id !== id);
  store.set("fq-history", [{ id, chapter: ch, at: Date.now(), meta: metaOf(meta) }, ...hist].slice(0, 50));

  const ctx = { bookId: id, itemId: item.item_id, version: item.version || "" };
  app.innerHTML = `
    <div class="fq-reader-bar" id="readerBar">
      <button class="transparent circle fq-icon-btn" type="button" aria-label="返回" data-back><i>${icon("back")}</i></button>
      <span class="fq-bar-title">${esc(meta.name)}</span>
      <button class="transparent circle fq-icon-btn" type="button" aria-label="加入书架" id="readerShelf"><i>${icon("bookmark")}</i></button>
      <button class="transparent circle fq-icon-btn" type="button" aria-label="分享" id="readerShare"><i>${icon("share")}</i></button>
    </div>
    <article class="fq-reader" id="reader">
      <div class="fq-read-col">
        <h1 class="fq-chapter-title">${esc(title)}</h1>
        <div class="fq-read-body">
          ${paras.map((para) => {
            const n = +counts[para.idx]?.count || 0;
            return `<p>${esc(para.text)}${n > 0 ? `<button class="fq-seg" type="button" data-seg="${esc(para.idx)}" data-count="${n}"
            aria-label="本段有 ${n} 条段评，查看">${n > 99 ? "99+" : n}</button>` : ""}</p>`;
          }).join("")}
        </div>
        <nav class="fq-read-foot" aria-label="章节导航">
          <button class="border" type="button" id="prevCh" ${ch <= 1 ? "disabled" : ""}>
            <i>${icon("chevL")}</i><span>上一章</span></button>
          <button class="border" type="button" id="nextCh" ${ch >= items.length ? "disabled" : ""}>
            <span>下一章</span><i>${icon("chevR")}</i></button>
        </nav>
      </div>
    </article>
    <div class="fq-read-progress" id="readProgress">
      <button class="transparent circle fq-icon-btn" type="button" aria-label="目录"
        data-go="#/book/${encodeURIComponent(id)}/directory"><i>${icon("list")}</i></button>
      <span>本章</span>
      <progress class="wavy" id="readBar" value="0" max="100" aria-label="本章阅读进度"></progress>
      <span id="readPct">0%</span>
      <button class="transparent circle fq-icon-btn" type="button" aria-label="阅读设置" id="readerSettings"><i>${icon("type")}</i></button>
    </div>`;
  paintIcons(app);
  $$("[data-back]").forEach((el) => el.addEventListener("click", () => {
    if (history.length > 1) history.back(); else location.hash = "#/";
  }));
  $$("[data-go]", app).forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.go; }));

  const bar = $("#readerBar"), foot = $("#readProgress");
  let barsOn = false;
  const toggleBars = (force) => {
    barsOn = force ?? !barsOn;
    bar.classList.toggle("show", barsOn);
    foot.classList.toggle("show", barsOn);
  };
  [bar, foot].forEach((el) => el.addEventListener("focusin", () => toggleBars(true)));
  $("#reader").addEventListener("click", (e) => {
    if (e.target.closest("button, a")) return;
    toggleBars();
  });
  $$("[data-seg]").forEach((btn) => btn.addEventListener("click", () =>
    openComments(ctx, btn.dataset.seg, +btn.dataset.count || 0)));
  $("#readerSettings").addEventListener("click", openReadSettings);
  $("#prevCh")?.addEventListener("click", () => { location.hash = `#/read/${encodeURIComponent(id)}/${ch - 1}`; });
  $("#nextCh")?.addEventListener("click", () => { location.hash = `#/read/${encodeURIComponent(id)}/${ch + 1}`; });
  $("#readerShelf").addEventListener("click", () => {
    const sh = shelf();
    if (!sh.includes(id)) { saveMeta(meta); store.set("fq-shelf", [id, ...sh]); }
    toast("已加入书架");
  });
  $("#readerShare").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); toast("链接已复制"); }
    catch { toast("复制失败，请手动复制地址栏链接"); }
  });
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const pct = max > 0 ? Math.round(scrollY / max * 100) : 100;
    const rb = $("#readBar"); if (rb) rb.value = pct;
    const rp = $("#readPct"); if (rp) rp.textContent = `${pct}%`;
  };
  readerScrollHandler = onScroll;
  addEventListener("scroll", onScroll, { passive: true });
  readerKeyHandler = (e) => {
    if (panel.open) return;
    if (e.key === "ArrowLeft" && ch > 1) location.hash = `#/read/${encodeURIComponent(id)}/${ch - 1}`;
    if (e.key === "ArrowRight" && ch < items.length) location.hash = `#/read/${encodeURIComponent(id)}/${ch + 1}`;
  };
  addEventListener("keydown", readerKeyHandler);
  onScroll();
  scrollTo(0, 0);
}

/* ---------------- 书架 / 历史 / 我的 ---------------- */
function pageShelf() {
  setNav("shelf");
  topbar(`<nav><h5 class="max">书架</h5>
    <button class="transparent circle fq-icon-btn" type="button" aria-label="搜索" data-go="#/search"><i>${icon("search")}</i></button></nav>`);
  bindSearch();
  const ids = shelf();
  const prog = progress();
  app.innerHTML = `<div class="fq-page">
    ${ids.length ? `<div class="fq-book-grid fq-shelf-grid">
      ${ids.map((id) => bookCard(metaById(id), prog[id] ? `读到第 ${+prog[id].chapter || 1} 章` : "尚未开始")).join("")}</div>`
      : emptyState("书架还是空的，去发现一本好书吧。", "去发现", "#/")}
  </div>`;
}

function pageHistory() {
  setNav("history");
  topbar(`<nav><h5 class="max">阅读历史</h5>
    ${history().length ? '<button class="transparent" type="button" id="clearHist">清空</button>' : ""}</nav>`);
  const hist = history();
  app.innerHTML = `<div class="fq-page">
    ${hist.length ? `<ul class="list">
      ${hist.map((h) => {
        const b = h.meta ? { ...metaById(h.id), ...h.meta } : metaById(h.id);
        return `<li><a href="#/read/${encodeURIComponent(b.id)}/${+h.chapter || 1}">
          <span class="fq-list-cover">${cover(b)}</span>
          <div class="max"><h6 class="small">${esc(b.name)}</h6>
            <div>读到第 ${+h.chapter || 1} 章 · ${new Date(h.at).toLocaleDateString("zh-CN")}</div></div>
          <i>${icon("chevR")}</i></a></li>`;
      }).join("")}</ul>`
      : emptyState("还没有阅读记录。", "去发现", "#/")}
  </div>`;
  paintIcons(app);
  $("#clearHist")?.addEventListener("click", () => { store.set("fq-history", []); pageHistory(); });
}

function pageMine() {
  setNav("mine");
  topbar(`<nav><h5 class="max">我的</h5></nav>`);
  const mode = themeMode();
  app.innerHTML = `<div class="fq-page">
    <article class="border" style="padding:1.25rem">
      <div style="display:flex;gap:1rem;align-items:center">
        <span class="fq-avatar" style="background:var(--primary);inline-size:3.5rem;block-size:3.5rem;font-size:1.375rem" aria-hidden="true">读</span>
        <div>
          <h1 style="font-size:1.25rem;margin:0">访客读者</h1>
          <p style="color:var(--on-surface-variant);margin-block-start:0.25rem">书架与进度保存在本机浏览器</p>
        </div>
      </div>
      <div class="fq-stat-row">
        <div class="fq-stat"><b>${shelf().length}</b><span>书架藏书</span></div>
        <div class="fq-stat"><b>${history().length}</b><span>读过</span></div>
      </div>
    </article>
    <section class="fq-section" aria-labelledby="setTitle">
      <div class="fq-section-head"><h2 id="setTitle">设置</h2></div>
      <ul class="list">
        <li><button type="button" id="themeRow" class="fq-setting-row">
          <i>${icon("contrast")}</i>
          <div class="max"><h6 class="small">外观</h6><div>${{ auto: "跟随系统", light: "浅色", dark: "深色" }[mode]}</div></div>
          <i>${icon("chevR")}</i></button></li>
        <li><a href="#/shelf"><i>${icon("shelf")}</i>
          <div class="max"><h6 class="small">我的书架</h6><div>${shelf().length} 本</div></div>
          <i>${icon("chevR")}</i></a></li>
        <li><a href="#/history"><i>${icon("history")}</i>
          <div class="max"><h6 class="small">阅读历史</h6><div>${history().length} 条</div></div>
          <i>${icon("chevR")}</i></a></li>
      </ul>
      <p style="color:var(--on-surface-variant);font-size:0.875rem;line-height:1.7;margin-block-start:1.5rem">
        本站为个人自托管阅读前端，内容来自公开接口，仅供个人学习交流。
        如有侵权或不当内容，请联系站长处理。</p>
    </section>
  </div>`;
  paintIcons(app);
  $("#themeRow").addEventListener("click", () => { cycleTheme(); pageMine(); });
}

/* ---------------- 路由 ---------------- */
let routeSeq = 0;
function route() {
  routeSeq++;
  if (readerKeyHandler) { removeEventListener("keydown", readerKeyHandler); readerKeyHandler = null; }
  if (readerScrollHandler) { removeEventListener("scroll", readerScrollHandler); readerScrollHandler = null; }
  document.removeEventListener("keydown", slashFocus);
  $("#topbar").style.display = "";
  closePanel();
  const hash = location.hash.replace(/^#/, "") || "/";
  const [path, qs] = hash.split("?");
  const parts = path.split("/").filter(Boolean);
  const params = new URLSearchParams(qs || "");
  document.body.classList.toggle("fq-reading", parts[0] === "read");
  document.body.dataset.route = parts[0] || "home";
  app.classList.remove("fq-page-enter"); void app.offsetWidth; app.classList.add("fq-page-enter");
  document.title = { "": "番茄阅读", search: "搜索 · 番茄阅读", book: "书籍详情 · 番茄阅读", read: "阅读 · 番茄阅读", shelf: "书架 · 番茄阅读", history: "阅读历史 · 番茄阅读", mine: "我的 · 番茄阅读" }[parts[0] || ""] || "番茄阅读";
  if (parts.length === 0) pageHome();
  else if (parts[0] === "search") pageSearch(params.get("q") || "");
  else if (parts[0] === "book" && parts[2] === "directory") pageDirectory(parts[1]);
  else if (parts[0] === "book") pageDetail(parts[1]);
  else if (parts[0] === "read") pageReader(parts[1], +parts[2] || 1);
  else if (parts[0] === "shelf") pageShelf();
  else if (parts[0] === "history") pageHistory();
  else if (parts[0] === "mine") pageMine();
  else pageHome();
  paintIcons(document);
  $$("[data-back]").forEach((el) => el.addEventListener("click", () => {
    if (history.length > 1) history.back(); else location.hash = "#/";
  }));
  $$("[data-go]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.go; }));
  window.ui?.();
  if (routeSeen) app.focus({ preventScroll: true });
  routeSeen = true;
}
let routeSeen = false;
addEventListener("hashchange", route);
applyTheme();
applyReadSettings();
paintIcons(document);
$("#themeBtnL")?.addEventListener("click", cycleTheme);
$("#skipLink")?.addEventListener("click", (e) => { e.preventDefault(); $("#app").focus(); });
route();
