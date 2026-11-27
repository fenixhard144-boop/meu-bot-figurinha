const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const sharp = require('sharp');

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const sock = makeWASocket({ auth: state, printQRInTerminal: false });
  sock.ev.on('creds.update', saveCreds);

  // Se ainda não conectou, gera código de pareamento
  if (!state.creds.registered) {
    const numero = process.env.PHONE_NUMBER; // Ex: 5579999999999
    setTimeout(async () => {
      try {
        const codigo = await sock.requestPairingCode(numero);
        console.log('SEU CODIGO E: ' + codigo);
        console.log('Digite esse codigo no seu WhatsApp!');
      } catch (e) { console.log('Erro codigo:', e.message); }
    }, 3000);
  }

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'open') console.log('BOT PRONTO! Manda foto com !figurinha');
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) start();
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;
    const texto = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').toLowerCase().trim();
    const caption = (msg.message.imageMessage?.caption || '').toLowerCase().trim();
    if (texto !== '!figurinha' && caption !== '!figurinha' && texto !== '!s' && caption !== '!s') return;
    const jid = msg.key.remoteJid;
    try {
      const imageMsg = msg.message.imageMessage;
      if (!imageMsg) {
        await sock.sendMessage(jid, { text: 'Manda uma foto com a legenda !figurinha' }, { quoted: msg });
        return;
      }
      const media = await sock.downloadMediaMessage(msg);
      const imgBuffer = Buffer.isBuffer(media) ? media : Buffer.concat(media);
      const webp = await sharp(imgBuffer).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp().toBuffer();
      await sock.sendMessage(jid, { sticker: webp }, { quoted: msg });
    } catch (e) {
      console.log('Erro:', e.message);
      await sock.sendMessage(jid, { text: 'Deu erro, tenta outra foto.' }, { quoted: msg });
    }
  });
}
start();
