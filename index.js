const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const sharp = require('sharp');

const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  }
});

client.on('qr', (qr) => {
  console.log('ESCANEIE O QR CODE ABAIXO:');
  qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
  console.log('BOT PRONTO! Mande uma foto com a legenda !figurinha');
});

client.on('message', async (msg) => {
  try {
    const texto = (msg.body || '').toLowerCase().trim();
    if (texto !== '!figurinha' && texto !== '!sticker' && texto !== '!s') return;
    if (!msg.hasMedia) {
      msg.reply('Manda uma foto com a legenda !figurinha');
      return;
    }
    const media = await msg.downloadMedia();
    if (!media || !media.mimetype.startsWith('image/')) {
      msg.reply('Precisa ser uma foto!');
      return;
    }
    const buffer = Buffer.from(media.data, 'base64');
    const webpBuffer = await sharp(buffer).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp().toBuffer();
    const sticker = new MessageMedia('image/webp', webpBuffer.toString('base64'), 'figurinha.webp');
    await msg.reply(sticker, undefined, { sendMediaAsSticker: true });
  } catch (e) {
    console.log('Erro:', e.message);
    msg.reply('Deu erro, tenta de novo com outra foto.');
  }
});

client.initialize();
