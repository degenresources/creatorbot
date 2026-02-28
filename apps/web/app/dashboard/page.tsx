'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import QuestForm from './QuestForm';
import QuestList from './QuestList';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Dashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [escrow, setEscrow] = useState<string | null>(null);

  useEffect(() => {
    async function checkAuth() {
      const wallet = localStorage.getItem('creatorbot_brand_wallet');
      const { data } = await supabase.auth.getSession();
      const email = data.session?.user?.email || null;

      if (!wallet && !email) {
        router.push('/login');
        return;
      }

      if (wallet) {
        const { data: profile } = await supabase
          .from('brand_profiles')
          .select('*')
          .eq('wallet_pubkey', wallet)
          .maybeSingle();
        setEscrow(profile?.escrow_pubkey || null);
      }

      if (email) {
        const { data: profile } = await supabase
          .from('brand_profiles')
          .select('*')
          .eq('email', email)
          .maybeSingle();
        setEscrow(profile?.escrow_pubkey || null);
      }

      setLoading(false);
    }

    checkAuth();
  }, [router]);

  if (loading) {
    return (
      <main>
        <div className="panel">Loading dashboard...</div>
      </main>
    );
  }

  return (
    <main>
      <div className="header">
        <h1>Brand Dashboard</h1>
        <p>Create quests, fund escrow, and track completions.</p>
        {escrow && <p className="tag">Escrow Wallet: {escrow}</p>}
      </div>
      <div className="grid">
        <QuestForm />
        <QuestList />
      </div>
    </main>
  );
}
