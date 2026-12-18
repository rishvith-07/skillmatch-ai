# Google sign-in for SkillMatch AI

Google sign-in is optional. You can use a guest workspace or create an email and password account without Google Cloud. You need one OAuth **Web application** client ID for the popup. Only the API reads the environment file. The browser gets the public ID from `GET /api/auth/google/config`.

## 1. Set up the project

1. Sign in to [Google Cloud Console](https://console.cloud.google.com/) with an account that can manage the project. Use the project selector at the top to choose an existing project or **New project**. Give it a name, click **Create** and select it.
2. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). If this is the first visit, choose **Get started**. Under **Branding**, enter the application name, a user support email and a developer contact email. Save the changes. Use accurate application links and verified domains when preparing a public site.
3. Open **Audience**. Use **External** for personal Google accounts. **Internal** restricts access to the selected Google Workspace organization. For an external app in testing, add the accounts that will try it under **Test users** if the console offers that setting. Save. Basic sign-in needs no access to Gmail, Drive or other Google APIs.
4. Open [Clients](https://console.cloud.google.com/auth/clients). Select the existing web client or choose **Create client** → **Web application**. Give it a recognizable name such as *SkillMatch local*.

## 2. Register the browser origins

Under **Authorized JavaScript origins**, add each relevant origin as its own entry. Include the scheme and exact port. Omit trailing slashes, paths and query strings.

| Origin | Use |
|---|---|
| `http://localhost` | Google's recommended local origin alongside the port-specific entries |
| `http://localhost:5173` | Windows and Linux launchers, recommended for development |
| `http://127.0.0.1:5173` | Optional numeric loopback address for the same Vite server |
| `http://localhost:8080` | Docker Compose web server |
| `http://127.0.0.1:8080` | Optional numeric loopback address for Docker Compose |

Use **localhost** throughout a test. Browsers keep cookies for localhost and 127.0.0.1 separate. The API on port 8000 is behind the web server. Temporary test ports use isolated databases and do not need OAuth registration.

Leave **Authorized redirect URIs** empty for this integration. The official button uses popup mode and a JavaScript callback. SkillMatch sends the returned credential to its same-origin API. It does not receive a redirect from Google. Save the client and copy the **Client ID** ending in `.apps.googleusercontent.com`. No client secret, downloaded JSON file or API key is required. See [Google's client setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) and [button configuration](https://developers.google.com/identity/gsi/web/guides/display-button).

## 3. Enable it locally

At the repository root create `.env` from [the template](../.env.example) **only if it does not already exist**. On Windows use the following command.

```powershell
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Edit these two lines, replacing the entire example value with the Web client ID.

```dotenv
GOOGLE_AUTH_ENABLED=true
GOOGLE_CLIENT_ID=YOUR_WEB_CLIENT_ID.apps.googleusercontent.com
```

Keep an existing `SECRET_KEY`. If it is empty, the development API generates a new key at startup and existing sessions end. To keep sessions across restarts, generate a random value with `python -c "import secrets; print(secrets.token_urlsafe(48))"` in a private terminal and set `SECRET_KEY` locally. Never share it. Keep `.env` out of Git. No `VITE_` variable is needed.

Stop the current launcher with **Ctrl+C** in its terminal and restart from the root.

| Environment | Command | Sign in |
|---|---|---|
| Windows PowerShell | `.\scripts\start.ps1` | [Development login](http://localhost:5173/login) |
| Linux | `python3.12 scripts/dev.py` | [Development login](http://localhost:5173/login) |
| Docker with a Linux engine | `docker compose up -d --build --wait` | [Container login](http://localhost:8080/login) |

The Compose stack keeps a separate database. If the public configuration looks stale, check environment overrides and recreate the API container with `docker compose up -d --force-recreate api`. This preserves the named data volume.

## 4. Verify the sign-in flow

1. On [development configuration](http://localhost:5173/api/auth/google/config), check that `enabled` is true and the public client ID matches the selected Web client. Open the home, sign-in or registration page while signed out.
2. Click **Continue with Google**. Choose an account and complete consent in the Google window. Closing it should leave you signed out. Use **cancel sign-in** to dismiss the local prompt. Only enter Google credentials on Google’s site.
3. With a new account, confirm the dashboard opens, **Settings → Sign-in methods** lists Google as connected and reloading keeps you signed in. Analyze a sample and bookmark it. Log out, check that a private URL asks you to sign in, then sign in again with the same Google identity and verify the bookmark returns. A different account should have its own empty history.
4. If a password account already uses the same email, first sign in to **that SkillMatch account** with its password. Open **Settings → Link Google**, confirm the SkillMatch password and select the matching Google account. This is an explicit link. An email match alone never joins accounts. Unlinking requires the account password and signs out other sessions. Google-only accounts keep their only login method.
5. From a guest report choose **Save to account**. After sign-in confirm the destination account. **Continue without saving** discards the temporary report. Refreshing before you decide clears that tab's guest data.

A visible button or a successful popup launch only checks client setup. A successful live verification requires completing the popup, receiving a signed-in SkillMatch session and checking the returning account. The [automated browser test](../frontend/tests/provider.spec.ts) uses an isolated loopback API, temporary signing keys and controlled certificate responses with the official verifier. It has no live Google account.

## Production

Create a separate Web client for the deployed site if possible. Add the exact public HTTPS origin to its authorized JavaScript origins and to `APP_ORIGINS`. Set the matching public client ID and enable flag, use a persistent strong key from a secret store and set `ENVIRONMENT=production`. Configure any required branding, domain verification and audience publishing in Google Cloud. Review [deployment settings](DEPLOYMENT.md) and preserve the [web server headers](../frontend/nginx.conf) at the outer proxy. Never enable authorization for an untrusted origin.

The [frontend](../frontend/src/components/GoogleButton.tsx) uses Google's hosted Identity Services script. The [API](../backend/app/api/google.py) calls [google-auth](https://google-auth.readthedocs.io/en/latest/reference/google.oauth2.id_token.html) and checks the signature, issuer, audience, time, verified email, stable subject and one-use browser challenge. Linking also binds the challenge to the active SkillMatch session. Successful verification issues the usual revocable application cookie. The database stores the Google subject and account association. The application discards the Google ID token. See [Google's server verification guidance](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

## Troubleshooting

| Symptom | What to check |
|---|---|
| Google unavailable or missing | Check the root file, enable flag, Web client ID format and overriding process variables. Restart the API and reload the page. Sign out first if already authenticated. |
| Origin mismatch or HTTP 403 on the Google frame | Use [localhost](http://localhost:5173/login). Compare the browser address with the origins saved on the **same** Web client. Save any missing entry and allow time for Google to apply changes. The numeric loopback address is a distinct origin. |
| Empty frame, blocked script or popup | Allow sign-in popups for this origin. Check content blockers, network access to `accounts.google.com/gsi/` and `Cross-Origin-Opener-Policy: same-origin-allow-popups`. Test in a current browser with cookies enabled. |
| Access denied | Confirm that the account matches the audience, Workspace policy and any test user restrictions. |
| Expired or invalid credential | Choose **Try Google again**. Each challenge is bound to this browser and valid for up to ten minutes. Check the server clock and client ID. Avoid reusing a previous popup. |
| API rejects a request or cannot verify | Check `APP_ORIGINS`, host consistency, the frontend proxy, persistent key and outbound HTTPS access to Google's signing certificates. Use the email option for a linked password account or continue as a guest. |
| Google works but email sign-in fails | A Google-only account has no password. Use Google to return. A password account can be linked only after signing in to it. |

Keep OAuth credentials, challenge values, ID tokens, session cookies, passwords and private documents out of diagnostic logs and issue reports.
