'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

const SIGN_MESSAGE = 'CreatorBot brand login';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [brandName, setBrandName] = useState('');
  const [twitterUrl, setTwitterUrl] = useState('');
  const [telegramHandle, setTelegramHandle] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'wallet' | 'error' | 'done'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    const session = localStorage.getItem('creatorbot_brand_wallet');
    if (session) {
      router.push('/dashboard');
    }
  }, [router]);

  async function loginWithEmail(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    setError('');

    const { error: err } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? `${window.location.origin}/dashboard` : undefined,
      },
    });

    if (err) {
      setError(err.message);
      setStatus('error');
      return;
    }

    await fetch('/api/brand/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        brand_name: brandName,
        twitter_url: twitterUrl,
        telegram_handle: telegramHandle,
        login_method: 'email',
      }),
    });

    setStatus('done');
  }

  async function loginWithWallet() {
    setStatus('wallet');
    setError('');

    const provider = (window as any).solana;
    if (!provider?.isPhantom) {
      setError('Phantom wallet not found. Please install Phantom.');
      setStatus('error');
      return;
    }

    try {
      await provider.connect();
      const pubkey = provider.publicKey?.toString();
      const encoded = new TextEncoder().encode(SIGN_MESSAGE);
      const signed = await provider.signMessage(encoded, 'utf8');

      await fetch('/api/brand/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wallet_pubkey: pubkey,
          signature: Array.from(signed.signature),
          message: SIGN_MESSAGE,
          brand_name: brandName,
          twitter_url: twitterUrl,
          telegram_handle: telegramHandle,
          login_method: 'wallet',
        }),
      });

      localStorage.setItem('creatorbot_brand_wallet', pubkey);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Wallet login failed');
      setStatus('error');
    }
  }

  return (
    <main>
      <div className="header">
        <h1>Brand Login</h1>
        <p>Log in to manage quests and escrow payments.</p>
      </div>
      <div className="grid">
        <form className="panel" onSubmit={loginWithEmail}>
          <h2>Email Login</h2>
          <label>
            Brand Name
            <input value={brandName} onChange={(e) => setBrandName(e.target.value)} required />
          </label>
          <label>
            Twitter URL
            <input value={twitterUrl} onChange={(e) => setTwitterUrl(e.target.value)} required />
          </label>
          <label>
            Telegram Handle
            <input value={telegramHandle} onChange={(e) => setTelegramHandle(e.target.value)} required />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <button type="submit">Send Magic Link</button>
          {status === 'done' && <p className="tag">Check your email for the login link.</p>}
          {status === 'error' && <p>{error}</p>}
        </form>

        <div className="panel">
          <h2>Wallet Login</h2>
          <p>Sign a message with Phantom to confirm wallet ownership.</p>
          <label>
            Brand Name
            <input value={brandName} onChange={(e) => setBrandName(e.target.value)} required />
          </label>
          <label>
            Twitter URL
            <input value={twitterUrl} onChange={(e) => setTwitterUrl(e.target.value)} required />
          </label>
          <label>
            Telegram Handle
            <input value={telegramHandle} onChange={(e) => setTelegramHandle(e.target.value)} required />
          </label>
          <button type="button" onClick={loginWithWallet}>Connect Phantom & Sign</button>
          {status === 'error' && <p>{error}</p>}
        </div>
      </div>
    </main>
  );
}
