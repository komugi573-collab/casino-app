(function (root) {
  const seconds = iso => {
    const m = /^P(?:(\\d+)D)?(?:T(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?)?$/.exec(iso || '');
    if (!m) return null;
    const [d, h, min, s] = m.slice(1).map(x => +x || 0);
    return d * 86400 + h * 3600 + min * 60 + s || null; // 0 = эфир/премьера
  };
  const fmt = s => s == null ? 'длительность не определена'
    : [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
      .filter((v, i) => i || v).map((v, i) => i ? String(v).padStart(2, '0') : v).join(':');
  function parseInput(raw) {
    const t = raw.trim();
    if (/^@[^\\s/]+$/.test(t)) return { type: 'handle', value: t };
    if (/^UC[\\w-]{22}$/.test(t)) return { type: 'id', value: t };
    if (!/^(https?:\\/\\/)?((www|m)\\.)?(youtube\\.com|youtu\\.be)\\//i.test(t)) return { type: 'name', value: t };
    const u = new URL(/^http/i.test(t) ? t : 'https://' + t);
    const p = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (u.hostname.endsWith('youtu.be')) return { type: 'video', value: p[0] };
    if (u.searchParams.get('v')) return { type: 'video', value: u.searchParams.get('v') };
    if (['shorts', 'live', 'embed'].includes(p[0])) return { type: 'video', value: p[1] };
    if (p[0] === 'channel') return { type: 'id', value: p[1] };
    if (p[0] === 'user') return { type: 'user', value: p[1] };
    if (p[0]?.startsWith('@')) return { type: 'handle', value: p[0] };
    return { type: 'name', value: p[p[0] === 'c' ? 1 : 0] || t };
  }
  const words = q => (q || '').toLowerCase().split(/[\\s,]+/).filter(Boolean);
  const hits = (v, w) => w.reduce((n, x) => n + (v.title.toLowerCase().includes(x) ? 3 : 0) + ((v.description || '').toLowerCase().includes(x) ? 1 : 0), 0);
  function filter(videos, { from, to, kind, query }) {
    const w = words(query), seen = new Set();
    return videos.filter(v => {
      const day = v.published.slice(0, 10);
      const short = v.duration != null && v.duration <= 180;
      if (seen.has(v.id) || (from && day < from) || (to && day > to)) return false;
      if ((kind === 'shorts' && !short) || (kind === 'long' && short)) return false;
      if (w.length && !hits(v, w)) return false;
      return !!seen.add(v.id);
    });
  }
  function rank(videos, sort, query) {
    const w = words(query);
    const key = { popular: v => v.views, new: v => Date.parse(v.published), relevant: v => hits(v, w) * 1e12 + v.views }[sort];
    return [...videos].sort((a, b) => key(b) - key(a));
  }
  // Рюкзак: сумма ближе к цели (допуск 2%), среди равных по точности — выше в рейтинге.
  function pick(ranked, target, pinned = []) {
    const used = new Set(pinned.map(v => v.id));
    const left = target - pinned.reduce((n, v) => n + (v.duration || 0), 0);
    if (left <= 0) return [...pinned];
    const pool = ranked.filter(v => v.duration && !used.has(v.id)).slice(0, 300);
    const cap = left + Math.max(...pool.map(v => v.duration), 0);
    const best = new Array(cap + 1).fill(null);
    best[0] = { score: 0, list: null };
    pool.forEach((v, i) => {
      const gain = v.duration * (1 - 0.9 * i / pool.length);
      for (let s = cap; s >= v.duration; s--) {
        const p = best[s - v.duration];
        if (p && (!best[s] || p.score + gain > best[s].score)) best[s] = { score: p.score + gain, list: { v, next: p.list } };
      }
    });
    const tol = Math.round(target * 0.02);
    let top = 0, topValue = -Infinity;
    best.forEach((b, s) => {
      if (!b) return;
      const miss = Math.max(0, Math.abs(left - s) - tol);
      const value = -miss * 1e9 + b.score / (s || 1) * 1e6 - Math.abs(left - s);
      if (value > topValue) { topValue = value; top = s; }
    });
    const out = [];
    for (let n = best[top].list; n; n = n.next) out.push(n.v);
    const order = new Map(pool.map((v, i) => [v.id, i]));
    return [...pinned, ...out.sort((a, b) => order.get(a.id) - order.get(b.id))];
  }
  const api = { seconds, fmt, parseInput, filter, rank, pick };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
