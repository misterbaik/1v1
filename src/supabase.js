import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL || 'https://gyxxxbmuulfynrivcbgi.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_D1V79BWbi9WI5Q2tOMA-uw_se4kmKX-';

export const supabaseReady = Boolean(key);
export const supabase = supabaseReady ? createClient(url, key) : null;
