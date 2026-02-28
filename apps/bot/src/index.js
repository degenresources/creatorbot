import 'dotenv/config';
import crypto from 'crypto';
import http from 'http';
import { Telegraf, Markup } from 'telegraf';
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import { createClient } from '@supabase/supabase-js';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const ENC_SECRET = process.env.BOT_KEY_ENC_SECRET;
const SOLANA_RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const PORT = Number(process.env.PORT || 3000);

if (!BOT_TOKEN || !SUPABASE_URL || !SUPABASE_SERVICE_KEY || !ENC_SECRET) {
  throw new Error('Missing required env vars. Check .env');
}

const bot = new Telegraf(BOT_TOKEN);
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false },
});
const solana = new Connection(SOLANA_RPC_URL, 'confirmed');
const sessions = new Map();

function encrypt(data) {
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash('sha256').update(ENC_SECRET).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(data, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decrypt(payload) {
  const raw = Buffer.from(payload, 'base64');
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const enc = raw.subarray(28);
  const key = crypto.createHash('sha256').update(ENC_SECRET).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(enc), decipher.final()]);
  return dec.toString('utf8');
}

function generateCaptcha() {
  const a = Math.floor(Math.random() * 9) + 1;
  const b = Math.floor(Math.random() * 9) + 1;
  return { prompt: `${a} + ${b} = ?`, answer: String(a + b) };
}

function mainMenu() {
  return Markup.inlineKeyboard([
    Markup.button.callback('Requests', 'menu_requests'),
    Markup.button.callback('Wallet', 'menu_wallet'),
  ]);
}

function walletMenu() {
  return Markup.inlineKeyboard([
    Markup.button.callback('View Address', 'wallet_address'),
    Markup.button.callback('Balance', 'wallet_balance'),
    Markup.button.callback('Send Funds', 'wallet_send'),
    Markup.button.callback('Back', 'menu_back'),
  ]);
}

async function getOrCreateUser(ctx) {
  const telegramId = String(ctx.from.id);
  const { data: existing } = await supabase
    .from('kol_profiles')
    .select('*')
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (existing) return existing;

  const keypair = Keypair.generate();
  const encrypted = encrypt(Buffer.from(keypair.secretKey).toString('base64'));

  const { data, error } = await supabase
    .from('kol_profiles')
    .insert({
      telegram_id: telegramId,
      telegram_username: ctx.from.username ?? null,
      wallet_pubkey: keypair.publicKey.toBase58(),
      wallet_secret_enc: encrypted,
      is_verified: false,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

bot.on('message', async (ctx, next) => {
  if (ctx.message?.text === '/start') {
    return next();
  }

  const telegramId = String(ctx.from.id);
  const { data: profile } = await supabase
    .from('kol_profiles')
    .select('id')
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (!profile) {
    await ctx.reply('Please send /start to begin.');
    return;
  }

  return next();
});

bot.start(async (ctx) => {
  await getOrCreateUser(ctx);
  const captcha = generateCaptcha();

  await supabase.from('kol_captcha').upsert({
    telegram_id: String(ctx.from.id),
    question: captcha.prompt,
    answer: captcha.answer,
    passed: false,
  });

  await ctx.reply('Welcome to @CreatorBot! Please send /start to begin.');
  await ctx.reply(`Solve this captcha to continue: ${captcha.prompt}`);
});

bot.on('text', async (ctx, next) => {
  const telegramId = String(ctx.from.id);
  const session = sessions.get(telegramId);

  if (session?.step === 'send_to') {
    sessions.set(telegramId, { step: 'send_amount', to: ctx.message.text.trim() });
    await ctx.reply('Enter amount in SOL to send:');
    return;
  }

  if (session?.step === 'send_amount') {
    const amount = Number(ctx.message.text.trim());
    if (!Number.isFinite(amount) || amount <= 0) {
      await ctx.reply('Invalid amount. Please enter a number in SOL.');
      return;
    }
    sessions.set(telegramId, { step: 'confirm_send', to: session.to, amount });
    await ctx.reply(
      `Confirm send ${amount} SOL to ${session.to}?`,
      Markup.inlineKeyboard([
        Markup.button.callback('Confirm', 'wallet_send_confirm'),
        Markup.button.callback('Cancel', 'wallet_send_cancel'),
      ])
    );
    return;
  }

  const { data: captcha } = await supabase
    .from('kol_captcha')
    .select('*')
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (captcha && !captcha.passed) {
    if (ctx.message.text.trim() === captcha.answer) {
      await supabase
        .from('kol_captcha')
        .update({ passed: true })
        .eq('telegram_id', telegramId);

      await ctx.reply('Captcha passed.');
      await ctx.reply('Choose an option:', mainMenu());
      return;
    }

    await ctx.reply('Incorrect captcha. Try again.');
    return;
  }

  return next();
});

bot.command('quest', async (ctx) => {
  const telegramId = String(ctx.from.id);
  const { data: captcha } = await supabase
    .from('kol_captcha')
    .select('*')
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (!captcha?.passed) {
    await ctx.reply('Please complete /start and pass the captcha first.');
    return;
  }

  await ctx.reply(
    'Test Quest: comment on this tweet and send the comment URL.\n\nhttps://x.com/example/status/1234567890'
  );
});

bot.hears(/https?:\/\/x\.com\/.+/i, async (ctx) => {
  const telegramId = String(ctx.from.id);
  const url = ctx.message.text.trim();

  await supabase.from('quest_submissions').insert({
    telegram_id: telegramId,
    comment_url: url,
    status: 'pending',
  });

  await ctx.reply(
    'Submission received. We will verify it shortly and activate your profile.'
  );
});

bot.command('status', async (ctx) => {
  const telegramId = String(ctx.from.id);
  const { data: profile } = await supabase
    .from('kol_profiles')
    .select('*')
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (!profile) {
    await ctx.reply('No profile found. Send /start to begin.');
    return;
  }

  await ctx.reply(
    `Profile\nWallet: ${profile.wallet_pubkey}\nVerified: ${profile.is_verified ? 'Yes' : 'No'}`
  );
});

bot.command('menu', async (ctx) => {
  await ctx.reply('Choose an option:', mainMenu());
});

bot.action('menu_back', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.reply('Choose an option:', mainMenu());
});

bot.action('menu_wallet', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.reply('Wallet options:', walletMenu());
});

bot.action('menu_requests', async (ctx) => {
  await ctx.answerCbQuery();
  const { data: quests } = await supabase
    .from('quests')
    .select('*')
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (!quests || quests.length === 0) {
    await ctx.reply('No active requests right now.', mainMenu());
    return;
  }

  const lines = quests
    .map((q) => `• ${q.name} — $${q.reward_usdc} — min followers ${q.min_followers}`)
    .join('\n');
  await ctx.reply(`Available requests:\n${lines}`, mainMenu());
});

bot.action('wallet_address', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = String(ctx.from.id);
  const { data: profile } = await supabase
    .from('kol_profiles')
    .select('*')
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (!profile) {
    await ctx.reply('No profile found. Send /start to begin.');
    return;
  }

  await ctx.reply(`Your Solana address:\n${profile.wallet_pubkey}`, walletMenu());
});

bot.action('wallet_balance', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = String(ctx.from.id);
  const { data: profile } = await supabase
    .from('kol_profiles')
    .select('*')
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (!profile) {
    await ctx.reply('No profile found. Send /start to begin.');
    return;
  }

  const pubkey = new PublicKey(profile.wallet_pubkey);
  const lamports = await solana.getBalance(pubkey);
  const sol = lamports / 1e9;
  await ctx.reply(`Balance: ${sol.toFixed(4)} SOL`, walletMenu());
});

bot.action('wallet_send', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = String(ctx.from.id);
  sessions.set(telegramId, { step: 'send_to' });
  await ctx.reply('Enter recipient Solana address:');
});

bot.action('wallet_send_cancel', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = String(ctx.from.id);
  sessions.delete(telegramId);
  await ctx.reply('Send cancelled.', walletMenu());
});

bot.action('wallet_send_confirm', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = String(ctx.from.id);
  const session = sessions.get(telegramId);
  sessions.delete(telegramId);

  if (!session?.to || !session?.amount) {
    await ctx.reply('Send session expired. Try again.', walletMenu());
    return;
  }

  const { data: profile } = await supabase
    .from('kol_profiles')
    .select('*')
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (!profile) {
    await ctx.reply('No profile found. Send /start to begin.');
    return;
  }

  try {
    const secret = decrypt(profile.wallet_secret_enc);
    const keypair = Keypair.fromSecretKey(Buffer.from(secret, 'base64'));
    const toPubkey = new PublicKey(session.to);
    const lamports = Math.round(Number(session.amount) * 1e9);

    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: keypair.publicKey,
        toPubkey,
        lamports,
      })
    );

    const signature = await solana.sendTransaction(tx, [keypair]);
    await ctx.reply(`Sent! Tx: ${signature}`, walletMenu());
  } catch (err) {
    await ctx.reply('Send failed. Check address/balance and try again.', walletMenu());
  }
});

bot.launch();

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('CreatorBot bot service');
});

server.listen(PORT, () => {
  console.log(`Health server listening on ${PORT}`);
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
