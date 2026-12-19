import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL || 'https://gyxxxbmuulfynrivcbgi.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseReady = Boolean(key);
export const supabase = supabaseReady ? createClient(url, key) : null;
