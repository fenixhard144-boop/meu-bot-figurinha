const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const sharp = require('sharp');
const fs = require('fs');

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const sock = makeWASocket({ auth: state, printQRInTerminal: false });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, qr, lastDisconnect } = update;
    if (qr) {
      console.log('ESCANEIE O QR CODE ABAIXO:');
      qrcode.generate(qr, { small: true });
    }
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
      const stream = await sock.downloadMediaMessage(msg);
      const buffer = Buffer.concat(stream instanceof Buffer ? [stream] : stream);
      // Baileys novo já retorna Buffer, se for stream converte
      const imgBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(await new Response(buffer).arrayBuffer());
      const webp = await sharp(imgBuffer).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp().toBuffer();
      await sock.sendMessage(jid, { sticker: webp }, { quoted: msg });
    } catch (e) {
      console.log('Erro:', e.message);
      await sock.sendMessage(jid, { text: 'Deu erro, tenta outra foto.' }, { quoted: msg });
    }
  });
}
start();
