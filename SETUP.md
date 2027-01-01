# INNOVIXA website setup

Steps 1 and 2 publish the site. Steps 3 to 5 switch on login, chat and tester sign-up (all free).

## 1. Upload to GitHub
1. Unzip this folder and upload everything inside it to the root of your repository, replacing the old files.
2. Delete the two old files in `.github/workflows/`: `sync-youtube.yml` and `jekyll-gh-pages.yml`.
3. Check that `.github/workflows/publish.yml` exists. If the hidden `.github` folder did not upload, use
   **Add file > Create new file**, type `.github/workflows/publish.yml` as the name and paste the contents.
4. You can also delete `assets/robot-workshop.gif` and `.png`; the new background does not use them.

## 2. Turn on publishing
1. **Settings > Pages > Source: GitHub Actions.**
2. **Actions > Publish INNOVIXA website > Run workflow.**
   If it fails at "Save video list", go to Settings > Actions > General > Workflow permissions > Read and write.

## 3. Create the private Google Sheet
1. Make a new Google Sheet called `INNOVIXA data`. Keep it private.
2. **Extensions > Apps Script.** Replace the code with `backend/Code.gs` and save.
3. **Project Settings > Script properties**, add:
   - `OWNER_EMAIL`: the Gmail address of this same Google account
   - `GOOGLE_CLIENT_ID`: from step 4
4. After step 4, choose the function `setup` in the editor and press **Run**. Allow the permissions.
   (Google shows an "unverified app" warning because it is your own script: Advanced > Go to project.)

## 4. Create the Google sign-in ID
1. Open https://console.cloud.google.com/apis/credentials and create a project.
2. Set up the consent screen (External), add your privacy page
   `https://innovixa.github.io/INNOVIXA/privacy.html`, and **publish** the app.
3. **Create credentials > OAuth client ID > Web application.**
4. Under **Authorized JavaScript origins** add `https://innovixa.github.io` (no path).
5. Copy the client ID into the script property from step 3.

## 5. Connect the website
1. In Apps Script: **Deploy > New deployment > Web app.** Execute as **Me**, access **Anyone**. Copy the URL ending in `/exec`.
2. In GitHub, edit `config.js` and paste that URL and the client ID. Commit.

After changing `Code.gs`, use **Deploy > Manage deployments > Edit > New version**, so the URL stays the same.

## Everyday use

**Videos:** upload to YouTube. The site updates by itself, usually within an hour.

**Add a project:** create a folder inside `projects/`, for example `projects/Line Follower Robot/`, containing:
- `icon.jpg` (or `.png`): the folder photo
- circuit diagram images, `.ino` code, PDFs, 3D files, anything else
- `info.txt` (optional): copy `projects/_TEMPLATE/info.txt`

In GitHub: **Add file > Upload files**, then drag the whole folder onto the `projects` folder page.

**Add an app or game:** same, inside `apps/`. Set `type` to `app` or `game`, and `status` to `testing` or
`released`. Other images in the folder show as screenshots.

**Chat:** you get an email for each message. Just press **Reply**. Within about a minute your answer shows in
the visitor's chat and is emailed to them. Keep the subject line unchanged.

**Testers:** you get an email, and the address appears in the `Testers` tab. Add it in Play Console under
your testing track, then mark the last column.

## Good to know
- Everything in the repository is public, including project files. Never upload passwords, Wi-Fi keys or API keys
  inside Arduino code.
- GitHub's web upload accepts files up to 25 MB.
- Google limits a free account to about 100 notification emails a day.
- GitHub pauses scheduled jobs after 60 days without repository activity. Open Actions and re-enable if videos stop updating.
- `requireLoginForSite: true` hides pages behind sign-in, but the files stay readable in a public repository.
