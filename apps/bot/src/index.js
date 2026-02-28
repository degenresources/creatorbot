import 'dotenv/config';
import crypto from 'crypto';
import { Telegraf } from 'telegraf';
import { Keypair } from '@solana/web3.js';
import { createClient } from '@supabase/supabase-js';
import http from 'http';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const ENC_SECRET = process.env.BOT_KEY_ENC_SECRET;
const PORT = Number(process.env.PORT || 3000);

if (!BOT_TOKEN || !SUPABASE_URL || !SUPABASE_SERVICE_KEY || !ENC_SECRET) {
  throw new Error('Missing required env vars. Check .env');
}

const bot = new Telegraf(BOT_TOKEN);
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false },
});

function encrypt(data) {
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash('sha256').update(ENC_SECRET).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(data, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function generateCaptcha() {
  const a = Math.floor(Math.random() * 9) + 1;
  const b = Math.floor(Math.random() * 9) + 1;
  return { prompt: `${a} + ${b} = ?`, answer: String(a + b) };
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

bot.start(async (ctx) => {
  const user = await getOrCreateUser(ctx);
  const captcha = generateCaptcha();

  await supabase.from('kol_captcha').upsert({
    telegram_id: String(ctx.from.id),
    question: captcha.prompt,
    answer: captcha.answer,
    passed: false,
  });

  await ctx.reply(
    `Welcome to @CreatorBot!\n\nSolve this captcha to continue: ${captcha.prompt}`
  );
});

bot.hears(/.*/, async (ctx, next) => {
  const telegramId = String(ctx.from.id);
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

      await ctx.reply(
        'Captcha passed. Send /quest to receive your test quest.'
      );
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
