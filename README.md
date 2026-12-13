# King Arthur Verifies

Just like Arthur accepts whatever proof the magician Merlin gives him, this bot
takes an email address as proof and lets the person into your Discord server.

New members click **✅ Verify**, type the email they used in your sign-up form,
and the bot:

1. looks the email up in the Google Sheet that holds your form responses,
2. gives them a role (which unlocks the rest of your server),
3. marks them as verified in the sheet, and
4. posts a welcome message in your introductions channel with the bio and
   LinkedIn profile they gave in the form.

All replies are visible only to the person verifying, so nobody else sees their
email. People can also verify with the slash command `/email <their-email>`.

## Is this right for your server?

It fits if:

1. Everyone who joins has to fill in a form first (e.g. Google Forms), and the
   responses are stored in a Google Sheet.
2. New members join with limited access, and a role gives them access to the
   rest of the server.
3. You're fine with the small risk that someone who got hold of your invite link
   could verify using the email of another applicant who hasn't verified yet.

## How it works

The bot is a small web server (Deno) that Discord calls whenever someone clicks
the button, submits the popup or uses `/email`. It doesn't need to run all the
time, so it fits free serverless hosting such as
[Deno Deploy](https://deno.com/deploy).

```mermaid
sequenceDiagram
    participant User as Discord User
    participant Discord as Discord
    participant Bot as King Arthur (Deno)
    participant Sheets as Google Sheets

    User->>Discord: Clicks "Verify"
    Discord->>Bot: Button interaction
    Bot-->>Discord: Open popup asking for email
    User->>Discord: Submits email (or types /email <email>)
    Discord->>Bot: Popup / command interaction (signature checked)
    Bot-->>Discord: "Thinking..." (replies instantly)
    Bot->>Sheets: Look up email

    alt Email not found
        Bot-->>Discord: "We did not find your email..."
    else Already verified
        Bot-->>Discord: "Looks like you're already verified."
    else Found and not verified
        Bot->>Discord: Give the verified role
        Bot->>Sheets: Set "Verified?" to TRUE
        Bot->>Discord: Post intro in #introductions
        Bot-->>Discord: "Successfully verified!"
    end
```

The bot replies with "thinking…" straight away and fills in the result once the
sheet lookup finishes, because Discord gives up on replies that take more than 3
seconds and sheet lookups often take 2–3 seconds.

If something fails, the person is told to contact you (see `ADMIN_USER_ID`
below). The sheet is only marked verified once the role has been given, so a
failed attempt can simply be retried.

---

## Setup

Expect about 30–45 minutes. You'll need a Google account, a Discord account with
admin rights on your server, and a GitHub account (for hosting on Deno Deploy).

As you go, collect these values. You'll enter them as settings in step 5:

| Setting                   | What it is                                                | Where it comes from |
| ------------------------- | --------------------------------------------------------- | ------------------- |
| `BOT_TOKEN`               | Your bot's password                                       | Step 3              |
| `DISCORD_PUBLIC_KEY`      | Lets the bot check requests really come from Discord      | Step 3              |
| `DISCORD_ROLE_ID`         | The role verified members get                             | Step 4              |
| `INTRODUCTION_CHANNEL_ID` | The channel where welcome messages are posted             | Step 4              |
| `ADMIN_USER_ID`           | _Optional._ Your Discord user ID, shown in error messages | Step 4              |
| `CLIENT_EMAIL`            | The Google service account's email                        | Step 2              |
| `PRIVATE_KEY_BASE64`      | The Google service account's private key, base64-encoded  | Step 2              |
| `SHEET_ID`                | Which Google Sheet to read                                | Step 1              |

### 1. Form and Google Sheet

1. Create your sign-up form (e.g. Google Forms) and link it to a Google Sheet.
2. The **first tab** of the sheet must have these column headers in row 1,
   spelled exactly like this:
   - `Email Address`. Google Forms creates this column automatically if you turn
     on **Settings → Responses → Collect email addresses**.
   - `LinkedIn Profile (Will be visible to other members)`
   - `Short Bio (Will be visible to other members)`
   - `Verified?`. Add this column yourself. Leave it empty; the bot fills in
     `TRUE`. Anything other than `TRUE` counts as not verified.

   If your form uses different question titles, either rename the columns or
   change the names in [sheet.ts](sheet.ts).
3. Copy the sheet's ID from its URL: `docs.google.com/spreadsheets/d/`
   **`<SHEET_ID>`** `/edit`.

Emails are matched exactly, including capital letters, so people need to type
their email the way they entered it in the form.

### 2. Google service account (lets the bot read the sheet)

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create
   a project (or pick an existing one).
2. Go to **APIs & Services → Library**, search for **Google Sheets API**, and
   click **Enable**.
3. Go to **IAM & Admin → Service Accounts → Create service account**. Give it
   any name; it doesn't need any roles.
4. Open the new service account → **Keys** → **Add key → Create new key →
   JSON**. A `.json` file downloads. Keep it private.
5. From that file:
   - `CLIENT_EMAIL` is the `client_email` field.
   - `PRIVATE_KEY_BASE64` is the `private_key` field, base64-encoded. On
     Linux/macOS:
     ```bash
     jq -r .private_key your-key-file.json | base64 -w0   # on macOS, use plain `base64` instead of `base64 -w0`
     ```
6. Share your Google Sheet with the `client_email` address as **Editor**, like
   sharing with a person.

If **Create new key** is blocked, your Google organization (e.g. a school or
company account) doesn't allow key downloads. Use a personal Google account
instead.

### 3. Discord application (the bot)

1. Go to the
   [Discord Developer Portal](https://discord.com/developers/applications) →
   **New Application**.
2. On **General Information**, copy the **Application ID** (needed in step 7)
   and the **Public Key** (`DISCORD_PUBLIC_KEY`).
3. On **Bot**, click **Reset Token** and copy it (`BOT_TOKEN`). It's only shown
   once.
4. On **OAuth2 → URL Generator**, tick the scopes `bot` and
   `applications.commands`, then the bot permissions **View Channels**, **Send
   Messages** and **Manage Roles**. Open the generated URL and add the bot to
   your server.

### 4. Discord server

1. Turn on **User Settings → Advanced → Developer Mode**. You can then
   right-click anything and choose **Copy ID**.
2. Create the role verified members should get, and give it access to your
   channels. Copy its ID (**Server Settings → Roles**, right-click the role) for
   `DISCORD_ROLE_ID`.

   ⚠️ Use your own role, **not** the role named after the bot that Discord
   created automatically. Discord doesn't allow anyone to give that one out.
3. In **Server Settings → Roles**, drag the bot's role **above** the verified
   role. A bot can only give roles that are below its own.
4. Create (or pick) a **verify** channel that new members can see, and an
   **introductions** channel. Make sure the bot can view and send messages in
   both. Copy the introductions channel's ID for `INTRODUCTION_CHANNEL_ID`.
5. _(Optional)_ Right-click your own name → **Copy User ID** for
   `ADMIN_USER_ID`. When verification fails, people are told to contact you,
   with your name shown as a clickable tag (you aren't pinged). Without it,
   messages say "contact an admin".

### 5. Deploy to Deno Deploy

1. **Fork** this repository on GitHub.
2. In your fork, delete the `"deploy"` section from `deno.json`. It points to
   the original author's Deno Deploy project.
3. Sign in to [Deno Deploy](https://dash.deno.com) with GitHub and create a new
   project from your fork. Choose the `main` branch, with `main.ts` as the entry
   point. Every push to `main` will then redeploy automatically.
4. In the project's **Settings → Environment Variables**, add all the settings
   from the table above.
5. Copy your project's public URL (e.g. `https://your-project.deno.dev`).

Any other host that runs Deno and gives you a public HTTPS URL works too.

### 6. Connect Discord to your deployment

1. In the Developer Portal, open your app → **General Information**.
2. Paste your public URL into **Interactions Endpoint URL** and click **Save**.

Discord immediately sends a test request. If saving fails, see
[Troubleshooting](#troubleshooting).

### 7. Register the `/email` command (optional)

The button is all most servers need. If you also want the `/email` slash
command, register it once:

```bash
curl -X POST "https://discord.com/api/v10/applications/<APPLICATION_ID>/commands" \
  -H "Authorization: Bot <BOT_TOKEN>" -H "Content-Type: application/json" \
  -d '{"name":"email","description":"Verify with the email you used in the form","options":[{"type":3,"name":"email","description":"Your email","required":true}]}'
```

It can take a few minutes to show up. (To make it appear instantly in a single
server, use `/applications/<APPLICATION_ID>/guilds/<SERVER_ID>/commands`
instead.)

### 8. Post the Verify button

Install [Deno](https://deno.com) on your computer, clone your fork, and create a
`.env` file in it with at least `BOT_TOKEN=<your bot token>`. `.env` is ignored
by git, so it won't be committed. Then run:

```bash
deno run --allow-net --allow-env --allow-read postVerifyButton.ts <verify-channel-id>
```

The script talks to Discord directly from your computer, so it doesn't need your
deployment to be running. Clicks on the button, though, go to your Interactions
Endpoint URL, so the deployment (step 5) must be live and set up (step 6) before
the button works.

The button message appears in your verify channel; pin it if you like. You only
need to do this once, since the same button keeps working after redeploys. To
change its text, edit [postVerifyButton.ts](postVerifyButton.ts), delete the old
message and run it again.

### 9. Stop people typing in the verify channel (recommended)

In the verify channel's permissions for `@everyone`, turn **off** **Send
Messages**. Leave **Use Application Commands** on if you registered `/email`.
People can still click the button, but can't post their email as a plain message
by mistake.

**Done!** Try it yourself first. An email that isn't in the sheet is a safe
test, since nothing gets changed.

---

## Testing changes locally

To try changes without touching your live server, use a separate test setup:

1. Create a second Discord application (step 3), a test server (step 4) and a
   test sheet with a few fake rows (step 1), shared with your service account.
2. Put all the test settings in `.env` in the repo folder.
3. Run the bot: `deno run -A main.ts`. It listens on `http://localhost:8000`.
4. Make it reachable from the internet with a tunnel, for example
   [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/):
   ```bash
   cloudflared tunnel --url http://localhost:8000
   ```
   It prints a `https://….trycloudflare.com` URL. Opening it in a browser should
   show `{"error":"Method Not Allowed"}`.
5. Set that URL as the **test** app's Interactions Endpoint URL (step 6), then
   post the button in your test server (step 8).

The tunnel URL changes every time you restart cloudflared. The bot reads `.env`
only at startup, so restart it after editing `.env`.

## Troubleshooting

| Problem                                                                        | Likely cause and fix                                                                                                                                                                     |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Developer Portal says the **endpoint URL could not be verified**               | The bot isn't reachable at that URL, or `DISCORD_PUBLIC_KEY` belongs to a different app. Open the URL in a browser: you should see `{"error":"Method Not Allowed"}`.                     |
| A cloudflared URL shows **Cloudflare error 1033**                              | cloudflared can't connect, often because the network blocks it. Try `cloudflared tunnel --protocol http2 --url http://localhost:8000`, or a different network (e.g. a phone hotspot).    |
| Clicking **Verify** says **"This interaction failed"** or **"didn't respond"** | The deployment is running old code, or the endpoint URL points somewhere else. Check the latest deployment is live.                                                                      |
| "We found your email, but I couldn't assign your role"                         | `DISCORD_ROLE_ID` is the bot's own role, or the bot's role isn't above the verified role (step 4). The bot's logs show the exact Discord error.                                          |
| Verified, but **no intro message** appears                                     | The bot can't see or post in the introductions channel, or `INTRODUCTION_CHANNEL_ID` is wrong.                                                                                           |
| "We did not find your email" for a valid applicant                             | The email doesn't match the sheet exactly (capitals, typos), the column isn't called `Email Address`, or the responses aren't on the sheet's first tab.                                  |
| Every attempt fails with "something went wrong"                                | Usually Google access: check the Sheets API is enabled, the sheet is shared with `CLIENT_EMAIL`, and `PRIVATE_KEY_BASE64` is base64 of the whole key, including the `-----BEGIN…` lines. |

Errors are logged to the bot's console: the **Logs** page on Deno Deploy, or
your terminal when running locally.

## Files

| File                                       | What it does                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| [main.ts](main.ts)                         | Starts the web server                                                                 |
| [handler.ts](handler.ts)                   | Handles Discord requests: the button, the popup, `/email`, and the verification steps |
| [signature.ts](signature.ts)               | Checks each request really comes from Discord                                         |
| [sheet.ts](sheet.ts)                       | Reads the Google Sheet and marks people as verified                                   |
| [discordApi.ts](discordApi.ts)             | Gives roles, posts intros, and updates the "thinking…" reply                          |
| [env.ts](env.ts)                           | Reads the settings from environment variables or `.env`                               |
| [ids.ts](ids.ts)                           | Internal IDs linking the button, the popup and its email field                        |
| [postVerifyButton.ts](postVerifyButton.ts) | One-time script that posts the Verify button                                          |
