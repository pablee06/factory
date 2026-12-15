# AI Trend Factory

Cloud-first web app for trend discovery, AI-assisted Reel scripts, multi-scene video generation, cloud rendering and **manual approval before Instagram publishing**.

## What is implemented

- Password-protected private dashboard.
- API settings page. Provider keys are encrypted with AES-256-GCM before being stored in Supabase; only connection status is returned to the browser.
- YouTube Data API search for recent, highly viewed videos.
- Google Trends related rising queries through SerpAPI.
- Gemini 2.5 Flash generates a German Reel concept, hook, caption, hashtags, voiceover text and scene prompts.
- Agnes AI starts one video generation prediction per storyboard scene. Up to 12 scenes are supported.
- FFmpeg / browserseitiger Videoschnitt assembles the generated scene clips into a vertical MP4 with scene text overlays.
- Video review and explicit approval step before Instagram publishing.
- Instagram Graph API Reels container creation and publishing.

## Important limitations (read before deploying)

- Video generation and rendering are paid services in normal production use. This is not a free unlimited video generator.
- The default Agnes AI input is `{ "prompt": "...", "duration": 5, "aspect_ratio": "9:16" }`. Model input schemas differ. If your chosen Agnes AI model expects different fields, enter a JSON object in **Agnes AI Input JSON** in Settings. Use `{{prompt}}` and `{{duration}}` placeholders, for example: `{"prompt":"{{prompt}}","duration":5,"aspect_ratio":"9:16"}`.
- Generated clips are currently five seconds each. The finished timeline is assembled from the scene clips. Actual duration is therefore approximately 5 seconds × number of scenes, not an exact time-stretch to 30/45/60 seconds.
- Gemini writes voiceover text, but automatic voice synthesis is not connected in this release. The generated clip sequence and on-screen scene text are rendered; add a TTS provider in a later release for narrated audio.
- FFmpeg / browserseitiger Videoschnitt's render URL is used as the public video URL for Instagram. FFmpeg / browserseitiger Videoschnitt temporary URLs can expire; publish promptly after review or configure permanent asset hosting in your FFmpeg / browserseitiger Videoschnitt account.
- Instagram publishing requires a Professional account, Meta app setup, the correct publishing permissions, a valid access token and a reachable public HTTPS video URL. Meta may require app review for public use.
- YouTube/Google Trends results depend on the provider API's coverage and quotas. No trend score is fabricated when the provider does not supply one.
- The app is designed as a single-admin private workspace, not a multi-user SaaS product.

## Deploy (Vercel + Supabase)

### 1. Create Supabase database

1. Create a Supabase project.
2. Open **SQL Editor**.
3. Run the complete contents of `supabase/schema.sql`.
4. Copy the Project URL and the `service_role` key from Project Settings → API. Keep the service role key private.

### 2. Deploy to Vercel

1. Push this folder to a new GitHub repository.
2. Import that repository in Vercel.
3. Add these environment variables in Vercel → Project → Settings → Environment Variables:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key |
| `ADMIN_PASSWORD` | A strong, unique admin password |
| `ENCRYPTION_KEY` | 64 hexadecimal characters (32 random bytes) |

Generate the encryption key with `openssl rand -hex 32` on any trusted terminal, or a password manager's secure random generator. Do not reuse the admin password as the encryption key.

4. Deploy. Open the Vercel URL and log in with `ADMIN_PASSWORD`.
5. Enter provider API keys in **API & Setup** inside the website. They are encrypted and saved in the Supabase `app_secrets` table.

### 3. Provider keys

| Provider | Required for | Where to create key |
|---|---|---|
| Google Gemini | Script and storyboard | https://aistudio.google.com/app/apikey |
| YouTube Data API v3 | YouTube trend discovery | https://console.cloud.google.com/apis/credentials |
| SerpAPI | Google Trends related queries | https://serpapi.com/manage-api-key |
| Agnes AI | AI video scenes | https://replicate.com/account/api-tokens |
| FFmpeg / browserseitiger Videoschnitt | Assemble/render final MP4 | https://dashboard.shotstack.io/ |
| Meta | Instagram Reels publishing | https://developers.facebook.com/ |

At least Gemini, Agnes AI and FFmpeg / browserseitiger Videoschnitt are needed for the complete production flow. YouTube and SerpAPI are alternative/combined trend sources. Instagram keys are only needed when you want to publish.

### 4. Instagram setup

1. Convert the Instagram account to Business or Creator.
2. Create/configure a Meta developer app and add the Instagram API product.
3. Obtain a token with the relevant Instagram content publishing permissions.
4. Find the Instagram Professional Account ID and enter it as `META_IG_USER_ID`.
5. Enter the token as `META_ACCESS_TOKEN`.
6. Set `META_GRAPH_VERSION` to the currently supported Graph API version shown in Meta documentation.
7. Ensure the final MP4 URL is publicly reachable over HTTPS.

### 5. Production flow

1. Open **Trend Radar**, search a niche or topic.
2. Choose a trend and click **Reel-Idee**. Gemini saves a script and scene prompts.
3. In **Video Studio**, click **KI-Clip starten**. Agnes AI creates each scene.
4. Click **Status prüfen** until all scenes finish. The app then queues FFmpeg / browserseitiger Videoschnitt rendering.
5. Click **Status prüfen** until the video is ready for review.
6. Open the video and check it. Click **Freigeben**.
7. Only then does **Auf Instagram** become available.

## Security notes

- Never put provider keys in frontend source code or `NEXT_PUBLIC_` variables.
- Never commit `.env` files.
- Supabase service-role access is used only by server routes. No public RLS policies are created.
- The session cookie is HTTP-only, secure in production and expires after 14 days.
- Set a strong `ADMIN_PASSWORD` and protect access to your Vercel/Supabase accounts with MFA.

## Local development

```bash
cp .env.example .env.local
# Fill all infrastructure values first
npm install
npm run dev
```

This app is deployed as a Node.js Next.js app on Vercel. Do not deploy the `app` folder as a static GitHub Pages site: the API routes and secret encryption require a server runtime.


## Kostenlose Videogenerierung

Die bisherige Replicate-/Shotstack-Anbindung wurde durch Agnes AI ersetzt. Hinterlege `AGNES_API_KEY` unter **API & Setup**. Die App startet einen asynchronen `agnes-video-v2.0`-Auftrag und fragt ihn über `video_id` ab. Der aktuelle kostenlose Zugang ist begrenzt und kann sich ändern. Die derzeit integrierte Generierung liefert einen einzelnen Clip von rund 18 Sekunden; ein längeres Mehrszenen-Montage-Rendering ist in dieser Version noch nicht enthalten.

Supabase-Migration erneut ausführen bzw. mindestens `alter table public.productions add column if not exists agnes_video_id text;` ausführen.
