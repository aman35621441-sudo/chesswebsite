# CKC Team Connect — Voice & Video Calling Setup (LiveKit SFU / Jitsi)

The CKC Team Connect backend (`worker/teamConnect.ts`) and staff mobile app (`(staff)/connect.tsx`) implement persistent staff-only group chat, authenticated attachment sharing, voice notes, read receipts, call session logs, and staff-only call authorization (`403` for all player accounts).

## Production SFU Configuration (LiveKit Recommended)
When ready to dedicate private CKC LiveKit WebRTC infrastructure:
1. Create a LiveKit Cloud project (or self-host LiveKit Server) and obtain:
   - `LIVEKIT_URL` (e.g. `wss://your-project.livekit.cloud`)
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
2. Add these secrets to Cloudflare Worker:
   ```
   wrangler secret put LIVEKIT_URL
   wrangler secret put LIVEKIT_API_KEY
   wrangler secret put LIVEKIT_API_SECRET
   ```
3. `worker/teamConnect.ts` generates signed short-lived LiveKit participant JWTs per authorized staff user automatically.

## Fallback Mode (Zero Extra Configuration)
Until `LIVEKIT_*` Worker secrets are configured, CKC Team Connect generates private per-session staff room URLs via Jitsi SFU while logging all call metadata (`started_by`, `participants`, timestamps) inside CKC's database.

## Expected Recurring Cost Summary
| Provider | Free Tier | Scaling Cost |
| --- | --- | --- |
| LiveKit Cloud (Build Plan) | 50 GB egress + 5,000 participant-mins / month (`$0`) | From `$50/mo` Ship tier for high video usage |
| Self-Hosted LiveKit / Jitsi VPS | `$0` software license | `$6–$12/mo` Linux VPS (2 vCPU / 4 GB RAM) |
| Cloudflare R2 Media Storage | 10 GB / month free (`$0`) | `$0.015/GB` above 10 GB |
