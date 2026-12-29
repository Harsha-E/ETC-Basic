# ETC Live Drop

A lightweight, real-time session hub for live mentoring — powered by **Supabase** (Auth, Postgres Realtime, Storage) and hosted on **GitHub Pages**.

## Links
- **Visitor Feed (share with attendees):** https://harsha-e.github.io/ETC-Basic/
- **Mentor Console:** https://harsha-e.github.io/ETC-Basic/admin.html

## How it works
1. **Before the session:** Open the Mentor Console, sign in, and stage your **Prompts**, **Links**, **Assets**, and **Notes** using **Save to Queue**. Queued items stay hidden from visitors at the database level (RLS).
2. **During the session:** Click **Send Live** on any item at the exact moment you need it. Attendees watching the Visitor Feed receive it instantly without refreshing (with toast + optional chime + `New` badge).
3. **Controls:** Pin key drops to the top, recall items back to the queue, edit/delete, show a **QR code** for attendees to join, and export/import JSON backups.

## Assets
- Uploads go to the public Supabase Storage bucket `drops`.
- Small files (`<650 KB`) auto-embed inline if Storage is unavailable, and external URLs (Google Drive, GitHub, image links) are supported directly.

## Local / Self-Hosting
1. Run `supabase/schema.sql` in your Supabase project's **SQL Editor**.
2. Create a mentor user in **Supabase → Auth → Users** and disable public sign-ups in **Auth → Sign In / Providers**.
3. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `js/config.js`.
4. Serve the folder with any static server or deploy via GitHub Pages (zero build step).
