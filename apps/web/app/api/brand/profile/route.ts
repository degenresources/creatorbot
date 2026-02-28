import { NextResponse } from 'next/server';
import crypto from 'crypto';
import nacl from 'tweetnacl';
import { PublicKey, Keypair } from '@solana/web3.js';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const ENC_SECRET = process.env.BRAND_KEY_ENC_SECRET || '';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false },
});

function encrypt(data: string) {
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash('sha256').update(ENC_SECRET).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(data, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

export async function POST(req: Request) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !ENC_SECRET) {
    return NextResponse.json({ error: 'Server not configured' }, { status: 500 });
  }

  const body = await req.json();
  const {
    wallet_pubkey,
    signature,
    message,
    email,
    brand_name,
    twitter_url,
    telegram_handle,
    login_method,
  } = body;

  if (login_method === 'wallet') {
    try {
      const pubkey = new PublicKey(wallet_pubkey);
      const sig = new Uint8Array(signature);
      const msg = new TextEncoder().encode(message);
      const ok = nacl.sign.detached.verify(msg, sig, pubkey.toBytes());
      if (!ok) {
        return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
      }
    } catch {
      return NextResponse.json({ error: 'Signature check failed' }, { status: 401 });
    }
  }

  const conflictKey = login_method === 'email' ? 'email' : 'wallet_pubkey';
  const conflictValue = login_method === 'email' ? email : wallet_pubkey;

  if (!conflictValue) {
    return NextResponse.json({ error: 'Missing login identifier' }, { status: 400 });
  }

  let escrow_pubkey = null;
  let escrow_secret_enc = null;

  const { data: existing } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq(conflictKey, conflictValue)
    .maybeSingle();

  if (!existing) {
    const escrow = Keypair.generate();
    escrow_pubkey = escrow.publicKey.toBase58();
    escrow_secret_enc = encrypt(Buffer.from(escrow.secretKey).toString('base64'));
  }

  const { error } = await supabase
    .from('brand_profiles')
    .upsert({
      wallet_pubkey: wallet_pubkey || null,
      email: email || null,
      brand_name,
      twitter_url,
      telegram_handle,
      escrow_pubkey,
      escrow_secret_enc,
      login_method,
    }, { onConflict: conflictKey });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
