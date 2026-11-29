// Хранилище в памяти. Интерфейс намеренно плоский, чтобы заменить на БД без правки логики.
'use strict';
const crypto = require('node:crypto');

const id = (prefix) => `${prefix}_${crypto.randomBytes(10).toString('hex')}`;

function initialState() {
  return {wheels:new Map(), activeByModel:new Map(), spins:new Map(), queues:new Map(), queueItems:new Map(),
    streams:new Map(), idem:new Map(), events:[], outbox:new Map()};
}

function createStore(state) {
  const {wheels, activeByModel, spins, queues, queueItems, streams, idem, events, outbox} = state;

  const audit = (type, data) => { events.push({ at: new Date().toISOString(), type, ...data }); };

  return {
    id, wheels, activeByModel, spins, queues, queueItems, streams, events, audit, outbox,

    queueOf(modelId) {
      if (!queues.has(modelId)) queues.set(modelId, []);
      return queues.get(modelId);
    },
    pendingQueue(modelId) {
      return this.queueOf(modelId).filter((q) => q.status === 'pending');
    },
    streamOf(modelId) {
      return streams.get(modelId) || { live: false, queue_limit: 5, buffer_s: 60, started_at: null, ends_at: null };
    },

    idemGet(platformId, key) { return idem.get(`${platformId}:${key}`); },
    idemPut(platformId, key, status, body, fingerprint) {
      idem.set(`${platformId}:${key}`, { at: Date.now(), status, body, fingerprint });
    },
    idemSweep(maxAgeMs = 24 * 3600 * 1000) {
      const cut = Date.now() - maxAgeMs;
      for (const [k, v] of idem) if (v.at < cut) idem.delete(k);
    },
  };
}

module.exports = { createStore, initialState };
