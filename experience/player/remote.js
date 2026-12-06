// Same-origin gateway. The platform authenticates the viewer before issuing a wheel token.
export function remotePlayer(wheel, {request = fetch, storage = localStorage, locks = navigator.locks} = {}) {
  let viewer, slot;
  const publicPath = '/wheels/' + encodeURIComponent(wheel) + '/public';
  async function api(token, path, options = {}) {
    const res = await request('/v1' + path, {...options, cache:'no-store',
      headers:{authorization:'Bearer ' + token, ...options.headers}});
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(data.message),{code:data.code,status:res.status});
    return data;
  }
  async function quote(signal) {
    const session = await request('/widget-token?wheel=' + encodeURIComponent(wheel),{signal,cache:'no-store'});
    if (!session.ok) throw new Error('Не удалось открыть сессию.');
    const token = (await session.json()).token;
    const w = await api(token,publicPath,{signal});
    if (!w.viewer_id || (viewer && w.viewer_id !== viewer) || w.wheel_id !== wheel || !Number.isSafeInteger(w.server_time))
      throw new Error('Обновите страницу для проверки сессии.');
    viewer = w.viewer_id;
    slot = JSON.stringify(['wheel.intent', wheel, viewer]);
    return {...w,token};
  }
  async function getState() {
    const w = await quote(AbortSignal.timeout(5000));
    const colors = ['#749384','#cbbb92','#8595a6','#cfaa91','#a5ae91'];
    return {version:wheel, viewerId:viewer, configHash:w.content_hash, price:w.current_price, available:!w.paused, viewerNonce:w.viewer_nonce, balance:null,
      spent:null, pending:!!storage.getItem(slot), items:w.items.map((i,n) => ({
        id:String(n),label:i.name,title:i.name,menu:i.price,ppm:i.ppm,color:colors[n%colors.length],kind:!i.price ? 'none' : i.role === 'jackpot' ? 'jackpot' : 'regular',
      }))};
  }
  async function receipt(token,intent, signal) {
    for (;;) {
      signal.throwIfAborted();
      const data = await api(token,'/spins/intent?' + new URLSearchParams({key:intent.key}),{signal});
      const spin = data.spin;
      if (spin?.status === 'committed') {
        storage.removeItem(slot);
        return {id:spin.id,itemIndex:spin.result.item_index,price:spin.paid_price,commit:spin.server_seed_hash,
          nonce:spin.nonce,clientSeed:spin.client_seed};
      }
      if ((!spin && data.server_time >= intent.until) || (spin && spin.status !== 'requested')) {
        storage.removeItem(slot);
        throw Object.assign(new Error(spin?.cancel_message || 'Вращение закрыто.'),{code:'INTENT_CLOSED'});
      }
      await new Promise(resolve => setTimeout(resolve,300));
    }
  }
  async function spin(req) {
    const w = await quote(req.signal);
    return locks.request(slot,{ifAvailable:true},async lock => {
      if (!lock) throw Object.assign(new Error('Открыто другое вращение.'),{code:'SPIN_IN_PROGRESS'});
      const pending = JSON.parse(storage.getItem(slot));
      if (pending) return receipt(w.token,pending,req.signal);
      // A status click from another tab must never turn into a new purchase.
      if (req.checkOnly) throw Object.assign(new Error('Проверка завершена.'),{code:'INTENT_CLOSED'});
      if (w.paused || w.current_price !== req.price || w.viewer_nonce !== req.viewerNonce || req.version !== wheel || req.configHash !== w.content_hash)
        throw Object.assign(new Error('Условия изменились.'),{code:'WHEEL_UPDATED'});
      req.signal.throwIfAborted();
      const intent = {key:req.key,until:w.server_time + 5000};
      storage.setItem(slot,JSON.stringify(intent)); // If storage fails, nothing has been submitted.
      try {
        await api(w.token,'/spins',{method:'POST',signal:req.signal,headers:{'content-type':'application/json','idempotency-key':req.key},
          body:JSON.stringify({wheel_id:wheel,shown_price:req.price,shown_nonce:req.viewerNonce,client_seed:req.clientSeed,accept_before:intent.until})});
      } catch (error) {
        if (error.status && error.status >= 400 && error.status < 500) storage.removeItem(slot);
        throw error;
      }
      return receipt(w.token,intent,req.signal);
    });
  }
  async function history() {
    const signal = AbortSignal.timeout(5000);
    const {token} = await quote(signal);
    return (await api(token,'/spins',{signal})).items;
  }
  return {getState,spin,history, get pending() { return !!slot && !!storage.getItem(slot); }};
}
