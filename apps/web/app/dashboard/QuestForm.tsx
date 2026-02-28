'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function QuestForm() {
  const [name, setName] = useState('');
  const [reward, setReward] = useState('50');
  const [minFollowers, setMinFollowers] = useState('5000');
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('saving');

    const { error } = await supabase.from('quests').insert({
      name,
      reward_usdc: Number(reward),
      min_followers: Number(minFollowers),
      status: 'active'
    });

    if (error) {
      setStatus('error');
      return;
    }

    setStatus('done');
    setName('');
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>Create Quest</h2>
      <label>
        Quest Name
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label>
        Reward (USDC)
        <input type="number" min="50" value={reward} onChange={(e) => setReward(e.target.value)} required />
      </label>
      <label>
        Minimum Followers
        <input type="number" min="0" value={minFollowers} onChange={(e) => setMinFollowers(e.target.value)} required />
      </label>
      <button type="submit">Create Quest</button>
      {status === 'done' && <p className="tag">Saved</p>}
      {status === 'error' && <p>Failed to save. Check env vars and Supabase table.</p>}
    </form>
  );
}
