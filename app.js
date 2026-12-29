const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('vp.' + k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem('vp.' + k, JSON.stringify(v)); return true; } catch { return false; } };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const button = (text, onclick, label) => el('button', { type: 'button', textContent: text, onclick, ariaLabel: label || text });
let found = [], list = [], excluded = new Set(), pinned = new Set(), target = 3600, last;

function status(text, retry) {
  $('status').replaceChildren(text, ...(retry ? [' ', button('Повторить', retry)] : []));
}
async function run(task) {
  $('go').disabled = true;
  try { await task(); } catch (e) { status(e.message, () => run(task)); }
  $('go').disabled = false;
}
function rebuild() {
  const free = Core.rank(found.filter(v => !excluded.has(v.id)), $('sort').value, $('query').value);
  list = Core.pick(free, target, list.filter(v => pinned.has(v.id)));
  render();
}
async function collect(channel) {
  $('choices').replaceChildren();
  const opts = { from: $('from').value, to: $('to').value, kind: $('kind').value, query: $('query').value };
  const r = await YT.uploads(channel.uploads, opts.from, status);
  found = Core.filter(r.videos, opts); list = []; excluded.clear(); pinned.clear();
  target = Math.round($('minutes').value * 60);
  const history = [$('author').value, ...load('history', []).filter(x => x !== $('author').value)].slice(0, 8);
  store('history', history); menus();
  rebuild();
  const unknown = found.filter(v => !v.duration).length;
  status(!found.length ? 'По этим условиям роликов нет. Расширьте период или уберите ключевые слова.'
    : `Подходящих роликов: ${found.length}.` + (unknown ? ` Без длительности: ${unknown}, их можно добавить вручную.` : '')
    + (r.truncated ? ' Просмотрены только последние 2000 загрузок канала.' : ''));
}
function move(i, d) { const j = i + d; if (list[j]) { [list[i], list[j]] = [list[j], list[i]]; render(); } }
function card(v, controls) {
  const url = 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id);
  return el('li', {},
    el('img', { src: v.thumb || '', alt: '', loading: 'lazy' }),
    el('div', {},
      el('a', { href: url, target: '_blank', rel: 'noopener', textContent: v.title }),
      el('p', { textContent: `${v.author}, ${new Date(v.published).toLocaleDateString('ru')}, ${Core.fmt(v.duration)}` }),
      el('div', { className: 'row' }, ...controls)));
}
function render() {
  const total = list.reduce((n, v) => n + (v.duration || 0), 0), diff = total - target;
  $('result').hidden = !found.length && !list.length;
  $('total').textContent = `${Core.fmt(total) || 0} из ${Core.fmt(target)}` +
    (diff ? `, ${diff > 0 ? 'больше' : 'меньше'} на ${Core.fmt(Math.abs(diff))}` : ', точно в цель');
  $('tape').replaceChildren(...list.map(v => el('i', { title: v.title, style: `width:${(v.duration || 0) / Math.max(total, target) * 100}%` })));
  $('list').replaceChildren(...list.map((v, i) => card(v, [
    button('↑', () => move(i, -1), 'Выше'),
    button('↓', () => move(i, 1), 'Ниже'),
    button(pinned.has(v.id) ? 'Открепить' : 'Закрепить', () => { pinned.has(v.id) ? pinned.delete(v.id) : pinned.add(v.id); render(); }),
    button('Убрать', () => { list.splice(i, 1); excluded.add(v.id); pinned.delete(v.id); render(); })])));
  const rest = found.filter(v => !list.some(x => x.id === v.id)).slice(0, 30);
  $('rest').replaceChildren(...rest.map(v => card(v, [button('Добавить', () => { excluded.delete(v.id); list.push(v); render(); })])));
}
function menus() {
  $('history').replaceChildren(...load('history', []).map(value => el('option', { value })));
  $('saved').replaceChildren(...load('saved', []).map((s, i) => el('li', {},
    button(s.name, () => run(() => open(i))),
    button('Удалить', () => { const a = load('saved', []); a.splice(i, 1); store('saved', a); menus(); }))));
}
async function open(i) {
  const all = load('saved', []), s = all[i];
  // Метаданные YouTube нельзя хранить без обновления дольше 30 дней.
  if (Date.now() - s.at > 30 * 864e5) {
    status('Обновляю сохранённые данные');
    s.list = await YT.videos(s.list.map(v => v.id)); s.at = Date.now(); store('saved', all);
  }
  list = [...s.list]; found = [...s.list]; target = s.target; excluded.clear(); pinned = new Set(s.pinned);
  render(); status(`Открыта подборка «${s.name}».`);
}
$('key').value = load('key', '');
$('form').onsubmit = e => {
  e.preventDefault();
  YT.setKey($('key').value); store('key', $('key').value.trim());
  if (!$('key').value.trim()) { $('settings').open = true; return status('Добавьте API-ключ YouTube в настройках.'); }
  run(async () => {
    status('Ищу канал'); $('choices').replaceChildren(); $('result').hidden = true;
    const options = await YT.find($('author').value);
    if (!options.length) return status('Канал не найден. Проверьте написание или вставьте ссылку.');
    if (options.length === 1 && Core.parseInput($('author').value).type !== 'name') return collect(options[0]);
    status('Выберите канал:');
    $('choices').replaceChildren(...options.map(c => el('li', {},
      el('img', { src: c.avatar, alt: '' }),
      button(c.title, () => run(() => collect(c))),
      el('a', { href: 'https://www.youtube.com/channel/' + c.id, target: '_blank', rel: 'noopener', textContent: 'Открыть канал' }))));
  });
};
$('update').onclick = rebuild;
$('save').onclick = () => {
  if (!list.length) return status('Подборка пустая, сохранять нечего.');
  const name = `${list[0].author}, ${Math.round(target / 60)} мин, ${new Date().toLocaleString('ru')}`;
  const ok = store('saved', [{ name, at: Date.now(), target, list, pinned: [...pinned] }, ...load('saved', [])]);
  menus(); status(ok ? 'Подборка сохранена в этом браузере.' : 'Браузер не дал сохранить подборку.');
};
$('copy').onclick = async () => {
  const text = list.map(v => `${v.title}\nhttps://www.youtube.com/watch?v=${v.id}`).join('\n');
  try { await navigator.clipboard.writeText(text); status('Ссылки скопированы.'); }
  catch { $('links').hidden = false; $('links').value = text; $('links').select(); }
};
menus();
