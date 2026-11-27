const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const sharp = require('sharp');
const { removeBackground } = require('@imgly/background-removal-node');
const fs = require('fs');

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-accelerated-2d-canvas', '--no-first-run', '--no-zygote', '--single-process', '--disable-gpu']
    }
});

client.on('qr', (qr) => {
    console.log('QR LINK: https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(qr));
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('BOT PRONTO! Pode mandar !fig');
});

client.on('message', async (msg) => {
    try {
        const texto = msg.body ? msg.body.toLowerCase().trim() : '';
        
        // Só responde se for comando de figurinha
        if (texto !== '!fig' && texto !== '!s' && texto !== '!sticker') return;
        if (!msg.hasMedia) {
            msg.reply('Manda a foto com a legenda !fig');
            return;
        }

        msg.reply('Fazendo sua figurinha... ⏳');
        const media = await msg.downloadMedia();
        const bufferOriginal = Buffer.from(media.data, 'base64');

        // Tira o fundo
        const semFundo = await removeBackground(bufferOriginal);
        const arrayBuffer = await semFundo.arrayBuffer();
        const bufferSemFundo = Buffer.from(arrayBuffer);

        // Converte pra figurinha 512x512
        const stickerBuffer = await sharp(bufferSemFundo)
            .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .webp({ quality: 80 })
            .toBuffer();

        const sticker = new MessageMedia('image/webp', stickerBuffer.toString('base64'), 'figurinha.webp');
        await msg.reply(sticker, undefined, { sendMediaAsSticker: true });

    } catch (e) {
        console.log('ERRO:', e);
        msg.reply('Deu erro, tenta de novo com outra foto!');
    }
});

client.initialize(); 