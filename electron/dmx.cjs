// Stage lighting over the network: Art-Net or sACN (E1.31), the two protocols almost every
// DMX node, lighting desk and lighting program (QLC+, Lightkey, MagicQ…) understand.
// The control window sends a target 512-channel frame; this process fades to it and keeps
// sending about 30 times a second, which DMX gear expects.
const dgram = require('node:dgram');
const crypto = require('node:crypto');

function artnetPacket(universe, seq, data) {
  const p = Buffer.alloc(18 + 512);
  p.write('Art-Net\0', 0, 'ascii');
  p.writeUInt16LE(0x5000, 8); // OpDmx
  p.writeUInt16BE(14, 10); // protocol version
  p.writeUInt8(seq, 12);
  p.writeUInt8(0, 13); // physical
  p.writeUInt8(universe & 0xff, 14); // SubUni
  p.writeUInt8((universe >> 8) & 0x7f, 15); // Net
  p.writeUInt16BE(512, 16);
  Buffer.from(data).copy(p, 18, 0, 512);
  return p;
}

function sacnPacket(universe, seq, data, cid, name = 'Sanctuary Presenter') {
  const p = Buffer.alloc(638);
  p.writeUInt16BE(0x0010, 0);
  p.writeUInt16BE(0x0000, 2);
  p.write('ASC-E1.17\0\0\0', 4, 'ascii');
  p.writeUInt16BE(0x7000 | (638 - 16), 16);
  p.writeUInt32BE(0x00000004, 18);
  cid.copy(p, 22, 0, 16);
  p.writeUInt16BE(0x7000 | (638 - 38), 38);
  p.writeUInt32BE(0x00000002, 40);
  p.write(name.slice(0, 63), 44, 'utf8');
  p.writeUInt8(100, 108); // priority
  p.writeUInt16BE(0, 109); // sync address
  p.writeUInt8(seq, 111);
  p.writeUInt8(0, 112); // options
  p.writeUInt16BE(universe, 113);
  p.writeUInt16BE(0x7000 | (638 - 115), 115);
  p.writeUInt8(0x02, 117);
  p.writeUInt8(0xa1, 118);
  p.writeUInt16BE(0x0000, 119);
  p.writeUInt16BE(0x0001, 121);
  p.writeUInt16BE(513, 123);
  p.writeUInt8(0, 125); // start code
  Buffer.from(data).copy(p, 126, 0, 512);
  return p;
}

const sacnMulticast = (u) => `239.255.${(u >> 8) & 0xff}.${u & 0xff}`;

function register(ipcMain) {
  const cid = crypto.randomBytes(16);
  let sock = null;
  let cfg = { on: false, protocol: 'artnet', host: '255.255.255.255', universe: 0 };
  let cur = new Float32Array(512);
  let from = new Float32Array(512);
  let target = new Float32Array(512);
  let fadeStart = 0;
  let fadeMs = 0;
  let seq = 0;
  let timer = null;
  let lastError = '';
  let sent = 0;

  function open() {
    if (sock) return;
    sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sock.on('error', (e) => (lastError = e.message));
    sock.bind(() => {
      try {
        sock.setBroadcast(true);
        sock.setMulticastTTL(8);
      } catch (e) {
        lastError = e.message;
      }
    });
  }
  function close() {
    clearInterval(timer);
    timer = null;
    try {
      sock?.close();
    } catch {
      /* closed */
    }
    sock = null;
  }
  function tick() {
    const t = fadeMs ? Math.min(1, (Date.now() - fadeStart) / fadeMs) : 1;
    for (let i = 0; i < 512; i++) cur[i] = from[i] + (target[i] - from[i]) * t;
    const data = Uint8Array.from(cur, (v) => Math.max(0, Math.min(255, Math.round(v))));
    seq = (seq + 1) & 0xff;
    const isSacn = cfg.protocol === 'sacn';
    const pkt = isSacn ? sacnPacket(cfg.universe || 1, seq, data, cid) : artnetPacket(cfg.universe || 0, seq, data);
    const host = isSacn && !cfg.host ? sacnMulticast(cfg.universe || 1) : cfg.host || '255.255.255.255';
    sock?.send(pkt, isSacn ? 5568 : 6454, host, (err) => {
      if (err) lastError = err.message;
      else {
        lastError = '';
        sent++;
      }
    });
  }

  ipcMain.handle('dmx:config', (_e, c) => {
    cfg = {
      on: !!c.on,
      protocol: c.protocol === 'sacn' ? 'sacn' : 'artnet',
      host: String(c.host || '').trim().slice(0, 64),
      universe: Math.max(0, Math.min(32767, Number(c.universe) || 0)),
    };
    if (cfg.on) {
      open();
      if (!timer) timer = setInterval(tick, 33);
    } else close();
    return { ok: true };
  });
  ipcMain.handle('dmx:frame', (_e, frame, ms) => {
    from = Float32Array.from(cur);
    target = Float32Array.from({ length: 512 }, (_, i) => Number(frame?.[i]) || 0);
    fadeMs = Math.max(0, Math.min(60000, Number(ms) || 0));
    fadeStart = Date.now();
    return { ok: true };
  });
  ipcMain.handle('dmx:status', () => ({ on: cfg.on, sent, error: lastError }));
}

module.exports = { register, artnetPacket, sacnPacket };
