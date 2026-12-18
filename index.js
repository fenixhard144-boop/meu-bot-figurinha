const { default: makeWASocket, useMultiFileAuthState, downloadMediaMessage, DisconnectReason } = require('@whiskeysockets/baileys')
const pino = require('pino')
const fs = require('fs')
const sharp = require('sharp')
const { exec } = require('child_process')

let tentandoReconectar = false

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth')
  const sock = makeWASocket({
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    auth: state,
    browser: ['Ubuntu', 'Chrome', '20.0.04']
  })

  sock.ev.on('creds.update', saveCreds)

  if (!sock.authState.creds.registered) {
    const num = process.env.NUMERO || '5579996094126'
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(num)
        console.log('CODIGO DE PAREAMENTO:', code)
      } catch(e) { console.log('Erro codigo:', e.message) }
    }, 3000)
  }

  sock.ev.on('connection.update', (u) => {
    const { connection, lastDisconnect } = u
    if (connection === 'open') {
      console.log('BOT PRONTO!')
      tentandoReconectar = false
    }
    if (connection === 'close') {
      const motivo = lastDisconnect?.error?.output?.statusCode
      console.log('Conexão fechada, motivo:', motivo)
      // 401 = deslogou, não adianta reconectar sozinho
      if (motivo === DisconnectReason.loggedOut) {
        console.log('DESLOGADO! Apague a pasta auth e pareie de novo.')
        return
      }
      if (!tentandoReconectar) {
        tentandoReconectar = true
        setTimeout(() => start(), 5000)
      }
    }
  })

  sock.ev.on('group-participants.update', async (anu) => {
    try {
      if (anu.action === 'add') {
        for (let p of anu.participants) {
          await sock.sendMessage(anu.id, { text: `Seja bem-vindo(a) @${p.split('@')[0]}! 🎉\nDigite *!menu* pra ver o que eu faço!`, mentions: [p] })
        }
      }
    } catch(e){}
  })

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0]
    if (!msg.message) return
    if (msg.key.fromMe && msg.message.stickerMessage) return
    if (msg.key.fromMe && !msg.message.imageMessage && !msg.message.videoMessage && !msg.message.conversation?.includes('!') && !msg.message.extendedTextMessage?.text?.includes('!')) return

    const from = msg.key.remoteJid
    let texto = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || msg.message.videoMessage?.caption || ''
    let textoLimpo = texto.toLowerCase().replace(/\s+/g, '')

    let midia = msg.message.imageMessage || msg.message.videoMessage || msg.message.documentMessage || msg.message.viewOnceMessage?.message?.imageMessage || msg.message.viewOnceMessage?.message?.videoMessage
    let ehVideo = !!(msg.message.videoMessage || msg.message.viewOnceMessage?.message?.videoMessage)

    if (textoLimpo === 'oi' || textoLimpo === 'ola' || textoLimpo === 'opa') {
      await sock.sendMessage(from, { text: 'Oi! Tudo bem? 😊\nManda uma foto com *!figurinha* ou digita *!menu*' }, { quoted: msg })
      return
    }

    if (textoLimpo === '!menu' || textoLimpo === '!ajuda' || textoLimpo === '!comandos') {
      await sock.sendMessage(from, { text: `*🤖 MENU DO BOT*\n\n*1.* Foto + *!figurinha* - vira figurinha\n*2.* Foto + *!s* - atalho rapidinho\n*3.* Vídeo até 15s + *!figurinha* - figurinha animada\n*4.* *!menu* - ver esse menu\n*5.* *!oi* - falar comigo` }, { quoted: msg })
      return
    }

    if (textoLimpo === '!figurinha' || textoLimpo === '!s' || textoLimpo === '!sticker' || textoLimpo === '!fig') {
      if (!midia) {
        await sock.sendMessage(from, { text: 'Manda uma foto ou vídeo com a legenda *!figurinha* 😉' }, { quoted: msg })
        return
      }
      try {
        await sock.sendMessage(from, { text: 'Fazendo sua figurinha... ⏳' }, { quoted: msg })
        const buffer = await downloadMediaMessage(msg, 'buffer', {}, { logger: pino({level:'silent'}), reuploadRequest: sock.updateMediaMessage })
        let stickerBuffer
        if (ehVideo) {
          fs.writeFileSync('temp.mp4', buffer)
          await new Promise((res, rej) => {
            exec('ffmpeg -y -i temp.mp4 -vf "fps=15,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2,split[a][b];[a]palettegen=max_colors=128:reserve_transparent=on:transparency_color=ffffff[p];[b][p]paletteuse" -t 15 -loop 0 temp.webp', (err) => err ? rej(err) : res())
          })
          stickerBuffer = fs.readFileSync('temp.webp')
        } else {
          stickerBuffer = await sharp(buffer).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp().toBuffer()
        }
        await sock.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg })
        console.log('Figurinha enviada!')
      } catch (e) {
        console.log('ERRO FIGURINHA:', e)
        await sock.sendMessage(from, { text: 'Deu erro, tenta com outro vídeo menor que 15 segundos 😅' }, { quoted: msg })
      }
    }
  })
}

start()

process.on('uncaughtException', (e) => console.log('Erro não tratado:', e))
process.on('unhandledRejection', (e) => console.log('Promise rejeitada:', e))
