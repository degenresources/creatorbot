export type Quest = {
  id: string;
  name: string;
  reward_usdc: number;
  min_followers: number;
  status: 'active' | 'paused' | 'completed';
  created_at: string;
};

export type KOLProfile = {
  id: string;
  telegram_id: string;
  telegram_username?: string | null;
  wallet_pubkey: string;
  x_handle?: string | null;
  is_verified: boolean;
  created_at: string;
};
