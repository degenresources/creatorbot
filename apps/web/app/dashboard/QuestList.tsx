'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function QuestList() {
  const [quests, setQuests] = useState<any[]>([]);

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from('quests').select('*').order('created_at', { ascending: false });
      setQuests(data || []);
    }

    load();
  }, []);

  return (
    <div className="panel">
      <h2>Active Quests</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Reward</th>
            <th>Min Followers</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {quests.map((quest) => (
            <tr key={quest.id}>
              <td>{quest.name}</td>
              <td>${quest.reward_usdc}</td>
              <td>{quest.min_followers}</td>
              <td>{quest.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
