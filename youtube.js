(function () {
  const cache = new Map();
  let key = '';
  async function get(path, params) {
    const url = `https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams(params);
    if (cache.has(url)) return cache.get(url);
    let res;
    try { res = await fetch(url + '&key=' + encodeURIComponent(key), { signal: AbortSignal.timeout(15000) }); }
    catch { throw new Error('Нет связи с YouTube. Проверьте сеть и повторите.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const reason = data.error?.errors?.[0]?.reason;
      console.warn('YouTube API', res.status, reason);
      throw new Error(/quota|rateLimit/i.test(reason) ? 'Квота YouTube API исчерпана. Повторите позже.'
        : `YouTube отклонил запрос (${res.status}). Проверьте API-ключ и его ограничения.`);
    }
    cache.set(url, data);
    return data;
  }
  const channel = c => ({ id: c.id, title: c.snippet.title, avatar: c.snippet.thumbnails.default.url, uploads: c.contentDetails.relatedPlaylists.uploads });
  const channels = async q => ((await get('channels', { part: 'snippet,contentDetails', ...q })).items || []).map(channel);
  async function videos(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) {
      const d = await get('videos', { part: 'snippet,contentDetails,statistics', id: ids.slice(i, i + 50).join(',') });
      for (const v of d.items || []) out.push({
        id: v.id, title: v.snippet.title, description: v.snippet.description.slice(0, 500), author: v.snippet.channelTitle,
        channelId: v.snippet.channelId, published: v.snippet.publishedAt, thumb: v.snippet.thumbnails.medium?.url,
        duration: Core.seconds(v.contentDetails.duration), views: +v.statistics?.viewCount || 0
      });
    }
    return out;
  }
  async function find(input) {
    const { type, value } = Core.parseInput(input);
    if (type === 'id') return channels({ id: value });
    if (type === 'handle') return channels({ forHandle: value });
    if (type === 'user') return channels({ forUsername: value });
    if (type === 'video') { const [v] = await videos([value]); return v ? channels({ id: v.channelId }) : []; }
    const d = await get('search', { part: 'snippet', type: 'channel', q: value, maxResults: 6 });
    const ids = (d.items || []).map(i => i.id.channelId);
    return ids.length ? channels({ id: ids.join(',') }) : [];
  }
  async function uploads(playlistId, from, progress) {
    const ids = []; let pageToken = '', pages = 0;
    do {
      const d = await get('playlistItems', { part: 'contentDetails', playlistId, maxResults: 50, ...(pageToken && { pageToken }) });
      const items = d.items || [];
      items.forEach(i => ids.push(i.contentDetails.videoId));
      pageToken = d.nextPageToken || '';
      progress(`Читаю список роликов: ${ids.length}`);
      if (from && items.length && items.every(i => (i.contentDetails.videoPublishedAt || '9').slice(0, 10) < from)) pageToken = '';
    } while (pageToken && ++pages < 40);
    progress('Получаю длительности и просмотры');
    return { videos: await videos([...new Set(ids)]), truncated: !!pageToken };
  }
  window.YT = { find, uploads, videos, setKey: k => { key = k.trim(); cache.clear(); } };
})();
