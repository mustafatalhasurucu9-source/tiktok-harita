const http = require('http');
const WebSocket = require('ws');
const { WebcastPushConnection } = require('tiktok-live-connector');

const PORT = process.env.PORT || 8080;
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('TikTok Live Harita Sunucusu Aktif!');
});

const wss = new WebSocket.Server({ server });
let tiktokConnection = null;

function broadcast(data) {
  const msg = JSON.stringify(data);
  wss.clients.forEach(c => {
    if (c.readyState === WebSocket.OPEN) c.send(msg);
  });
}

function connectToTikTok(username) {
  if (tiktokConnection) {
    try { tiktokConnection.disconnect(); } catch (e) {}
  }
  broadcast({ type: 'STATUS', message: `@${username} yayınına bağlanılıyor...` });

  tiktokConnection = new WebcastPushConnection(username, {
    processInitialData: false,
    enableExtendedGiftInfo: true
  });

  tiktokConnection.connect()
    .then(state => broadcast({ type: 'STATUS', message: `Bağlandı! Oda ID: ${state.roomId}` }))
    .catch(err => broadcast({ type: 'STATUS', message: `Bağlantı hatası: ${err.message}` }));

  tiktokConnection.on('gift', (data) => {
    if (data.giftType === 1 && !data.repeatEnd) return;
    broadcast({
      type: 'GIFT_EVENT',
      payload: {
        username: data.uniqueId,
        nickname: data.nickname,
        avatarUrl: data.profilePictureUrl,
        giftId: data.giftId,
        giftName: data.giftName,
        repeatCount: data.repeatCount || 1,
        repeatEnd: true,
        diamondCount: data.diamondCount || 1
      }
    });
  });

  tiktokConnection.on('like', (data) => {
    broadcast({
      type: 'LIKE_EVENT',
      payload: {
        username: data.uniqueId,
        nickname: data.nickname,
        avatarUrl: data.profilePictureUrl,
        likeCount: data.likeCount || 1
      }
    });
  });
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      if (msg.type === 'CONNECT_TIKTOK' && msg.username) {
        connectToTikTok(msg.username.replace(/^@/, ''));
      }
    } catch (e) {}
  });
});

server.listen(PORT, () => console.log(`Sunucu ${PORT} portunda çalışıyor...`));
