/* Кэш рядов по режимам и станциям. */
window.PeriodCache = (() => {
  const CACHE_KEY = 'ges_cache_v19';
  const TTL = { history:12*3600*1000, forecast:30*60*1000, climate:7*24*3600*1000 };

  /* localStorage читаем/парсим ОДИН раз и держим снимок в памяти: раньше
     getCached/getStaleCached/setCached на каждую станцию делали JSON.parse
     всего блока (0.5-1 МБ на history) — 5 парсов на загрузку режима.
     Запись — write-behind: помечаем грязным и сбрасываем пачкой. */
  let cacheMem = null;         // снимок блока
  let cacheDirty = false;
  let cacheFlushTimer = 0;

  function cacheSnapshot(){
    if (cacheMem === null){
      try { cacheMem = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); }
      catch(e){ cacheMem = {}; }
      if (!cacheMem || typeof cacheMem !== 'object') cacheMem = {};
    }
    return cacheMem;
  }
  function markCacheDirty(){
    cacheDirty = true;
    if (cacheFlushTimer) return;
    const flush = () => {
      cacheFlushTimer = 0;
      if (!cacheDirty) return;
      cacheDirty = false;
      writeCacheAll(cacheSnapshot());
    };
    if ('requestIdleCallback' in window) cacheFlushTimer = requestIdleCallback(flush, { timeout: 2000 });
    else cacheFlushTimer = setTimeout(flush, 400);
  }
  function invalidateCacheSnapshot(){ cacheMem = null; }
  window.addEventListener('pagehide', () => {
    if (cacheDirty){ cacheDirty = false; writeCacheAll(cacheSnapshot()); }
  });

  function writeCacheAll(o){
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(o)); }
    catch(e){
      /* квота кончилась — выкидываем самый старый режим и пробуем ещё раз */
      try {
        const keys = Object.keys(o);
        if (keys.length > 1){ delete o[keys[0]]; localStorage.setItem(CACHE_KEY, JSON.stringify(o)); }
        else localStorage.removeItem(CACHE_KEY);
      } catch(_){}
    }
  }
  function getCached(mode,id){
    const e = cacheSnapshot()[mode]?.[id];
    if(!e) return null;
    if(Date.now()-e.ts > TTL[mode]) return null;
    return e.data;
  }
  function getCacheEntryTS(mode,id){
    const e = cacheSnapshot()[mode]?.[id];
    return e ? e.ts : 0;
  }
  function getStaleCached(mode,id){
    const e = cacheSnapshot()[mode]?.[id];
    return e ? e.data : null;
  }
  function compressData(data){
    return {
      hydro: { time: data.hydro.time, q: data.hydro.q.map(v => v==null?null:Math.round(v)) },
      clim: { time: data.clim.time,
        t: data.clim.t.map(v => v==null?null:Math.round(v*10)/10),
        p: data.clim.p.map(v => v==null?null:Math.round(v*10)/10) },
      meta: data.meta || null
    };
  }
  function setCached(mode,id,data){
    const a = cacheSnapshot(); if(!a[mode]) a[mode]={};
    a[mode][id]={ ts:Date.now(), data: compressData(data) };
    markCacheDirty();
  }

  return { getCached, getCacheEntryTS, getStaleCached, setCached, invalidateCacheSnapshot };
})();
