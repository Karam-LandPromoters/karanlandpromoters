
// Supabase connection settings for Karam Land Promoters website
// This key is the PUBLIC "anon/publishable" key — safe to use in browser code.
// NEVER put the "secret" key here.

const SUPABASE_URL = 'https://bvplkhotjtjvyncxefmu.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_j4UuAu4CbLn9ixVyZ3g9rA_6QAAf53o';

// Creates one shared Supabase client used by land-substation.js
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
