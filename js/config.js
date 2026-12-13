/* SWARM settings. Leave both blank and the site runs in local demo mode (swarms live in each visitor's browser).
   Fill them in from Supabase > Project Settings > API and every swarm, job and output is shared and live.
   The anon key is meant to be public: the database only allows the safe functions in supabase/schema.sql.
   NEVER put the service_role key or an Anthropic key in this file. Those go in Supabase secrets (see SETUP.md). */
window.SWARM_CONFIG = {
  supabaseUrl: '',      // e.g. 'https://abcdefgh.supabase.co'
  supabaseAnonKey: ''   // the "anon public" key
};
