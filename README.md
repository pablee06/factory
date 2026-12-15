# AI Trend Factory

Private Next.js dashboard for trend discovery, German Reel scripts, multi-scene AI video generation and manual review before Instagram publishing.

## Implemented

- Password-protected single-admin dashboard.
- Provider keys encrypted with AES-256-GCM in Supabase.
- YouTube Data API trend search and optional Google Trends via SerpAPI.
- Gemini 2.5 Flash script and storyboard generation.
- Multi-scene asynchronous video generation (one provider task per storyboard scene).
- Agnes AI (`agnes-video-v2.0`) is the primary video provider.
- BigModel / Zhipu `CogVideoX-Flash` is the fallback when an Agnes scene task cannot be started.
- Status polling for all generated scene clips.
- Explicit approval before Instagram publishing.
- Instagram Graph API Reels publishing after approval.

## Important: what is not finished yet

This version generates the individual scene clips and tracks their status. It does **not yet assemble the clips into one final MP4**, synthesize the voiceover, mix music, or burn subtitles into the final video. A `clips_ready` production means all scene clips are ready, not that the finished Reel is ready for Instagram. Do not approve/publish those clips as a final Reel.

A reliable free cloud FFmpeg worker is not included. Vercel serverless functions have execution and resource limits; long-running media rendering is not a safe assumption for a free deployment. The final rendering stage needs a separately chosen runtime or a browser-side FFmpeg workflow. This project intentionally does not pretend that a paid rendering API is free.

## Provider notes

### Agnes AI

- Video endpoint: `POST https://apihub.agnes-ai.com/v1/videos`
- Model: `agnes-video-v2.0`
- Result polling uses `GET https://apihub.agnes-ai.com/agnesapi?video_id=...&model_name=agnes-video-v2.0`.
- Each storyboard scene is submitted as its own short vertical clip.
- Agnes quotas and free access depend on the account and can change. Check the current Agnes console before generating.

### BigModel / Zhipu

- API base: `https://open.bigmodel.cn/api/paas/v4`
- Create task: `POST /videos/generations`
- Model: `cogvideox-flash`
- Poll task: `GET /async-result/{id}`
- The provider currently lists CogVideoX-Flash as a free model, subject to provider-side rate/concurrency limits and availability. Verify the current official pricing and account eligibility before relying on it.

## Deploy (Vercel + Supabase)

### 1. Supabase

1. Create a Supabase project.
2. Open **SQL Editor**.
3. Run the complete `supabase/schema.sql`.
4. Copy the Project URL and the `service_role` key from Project Settings → API. Keep the service role key private.

### 2. Vercel

Set these environment variables:

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key |
| `ADMIN_PASSWORD` | Strong, unique admin password |
| `ENCRYPTION_KEY` | Exactly 64 hexadecimal characters (32 random bytes) |

Generate an encryption key with `openssl rand -hex 32`. **Keep the existing `ENCRYPTION_KEY` unchanged** if encrypted provider keys already exist in Supabase.

Push the project to GitHub, import it in Vercel and deploy. Log in using `ADMIN_PASSWORD`.

### 3. Provider keys

| Provider | Key | Purpose |
|---|---|---|
| Google AI Studio | `GEMINI_API_KEY` | Reel scripts and storyboards |
| Agnes AI | `AGNES_API_KEY` | Primary video generation |
| BigModel / Zhipu | `BIGMODEL_API_KEY` | CogVideoX-Flash fallback |
| Google Cloud | `YOUTUBE_API_KEY` | YouTube trend discovery |
| SerpAPI | `SERPAPI_KEY` | Optional Google Trends data |
| Meta | `META_ACCESS_TOKEN` | Optional Instagram publishing |
| Meta | `META_IG_USER_ID` | Instagram Professional Account ID |
| Meta | `META_GRAPH_VERSION` | Current Graph API version |

Agnes and BigModel are alternative video providers. Add both keys to enable fallback. If only BigModel is configured, it is used directly. Gemini and a video provider are required for the current workflow. Trend and Instagram keys are optional.

### 4. Production flow

1. Search for trends in **Trend Radar**.
2. Generate a script and scene plan with Gemini.
3. Start video generation in **Video Studio**.
4. The app submits one video task per scene to Agnes AI. If a scene task cannot be started there, it attempts BigModel.
5. Poll the status until all clips are complete.
6. **Important:** final assembly, voiceover, music and subtitles are not implemented yet in this version.

## Security

- Never put provider keys in frontend code or `NEXT_PUBLIC_` variables.
- Never commit `.env` files.
- Supabase service-role access is server-only.
- Provider keys are encrypted before being stored.
- The app uses a private single-admin workspace, not a multi-user SaaS product.

## Local development

```bash
cp .env.example .env.local
npm install
npm run dev
```

This app requires a Node.js server runtime. It cannot be deployed as a static GitHub Pages site because its API routes and secret encryption need a server.
