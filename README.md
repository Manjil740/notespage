# Study Atlas

Study Atlas is an offline study library for Bagmati University’s first-semester Bachelor of Information Technology courses. Its 36 chapters bring together the five subject guides, 324 solved questions, 72 additional unanswered exercises, diagrams, and interactive examples.

## Open the library

If you downloaded the ZIP, extract it first. Open [index.html](index.html) in a browser and choose **Explore subjects**. Keep the HTML files, `assets/`, and `downloads/` together when moving the library. The chapters, diagrams, and PDFs work offline. External references require internet access.

## Reading appearance

Use **Theme** in the header to choose **Dark**, **Light**, or **System**. System follows your device’s appearance. Your choice carries across the library, including when reading the extracted site offline. PDF files use their original print colours.

## Find a subject

| Course | Subject | Chapters |
| --- | --- | ---: |
| BIT411 | [Foundations of Information Technology](bit411.html) | 6 |
| BIT412 | [Programming in C](bit412.html) | 10 |
| BIT413 | [Digital Logic](bit413.html) | 7 |
| BIT414 | [Mathematics](bit414.html) | 6 |
| BIT415 | [Economics](bit415.html) | 7 |

Each subject overview lists its chapters and exam format. Inside a chapter, use **Original questions** to attempt a problem, then **Worked solutions** to check your reasoning. Mathematics includes numbered working for all 54 original questions. Use **Unanswered practice** to test the same skills on two fresh problems per chapter.

## Download or print

Use **Download PDF** at the top of the homepage for the [combined 263-page guide](downloads/Semester-One.pdf). The download at the end of each subject or chapter page opens that subject’s original PDF. The chapter pages also contain the new exercises, interactive examples, and expanded mathematics working.

## Study with AI

The [prompting guide](prompt-ai.html) includes a reusable syllabus-based prompt, examples for requesting hints, and ways to check generated answers. The [FAQ](faq.html) explains how to use the guides for timed practice and revision.

## Creator

[Manjil Timalsina](creator.html) · [GitHub](https://github.com/Manjil740) · [Instagram](https://www.instagram.com/pretty_unwanted/)

## Publish the study community

The published site adds username/password accounts, chapter discussions, likes, profile pictures, private warnings and a moderation desk. The public pages still work offline. The community requires the running API and a persistent database.

1. Create a Turso **libSQL** database and a database-scoped read/write token. Turso's [Free plan](https://turso.tech/pricing) lists **5 GB total storage**. Use a fresh token if one was ever shared in chat, a screenshot or a commit.
2. In Vercel, open **notespage → Settings → Environment Variables**. Use the following **Key** and **Value** pairs in **Production**. The **Note** field is optional.

   | Key | Value | Type |
   | --- | --- | --- |
   | `TURSO_DATABASE_URL` | The database's full `libsql://…turso.io` URL | Config |
   | `TURSO_AUTH_TOKEN` | A read/write token for this database | Secret |
   | `ATLAS_ADMIN_PASSWORD` | A unique first-login password of 10–128 characters | Secret |

3. Deploy the repository from its root on Vercel. Its configuration runs `node scripts/build.mjs`, serves `dist/`, and deploys `api/community.js` as a Node 24 function. After changing a Vercel environment variable, redeploy production so the function receives it. Use a separate database and secrets for previews if you enable them.
4. Open [the published sign-in page](https://notespage.vercel.app/login.html). Choose **Sign in** and enter **Manjil Timalsina** and the bootstrap password. The first successful owner sign-in creates the protected account. Public registration always reserves this username. Open **My profile → Open moderation desk**.
5. After confirming owner access, remove `ATLAS_ADMIN_PASSWORD` from Vercel and redeploy. The account now uses its stored password hash. Change the password in **My profile → Profile picture and password**. Changing it signs out all sessions for that account.

## Daily moderation

- **All comments** shows questions, feedback, replies and updates from all 36 chapters, newest first. **View thread** opens the discussion. A moderator's reply appears as **Admin answer**.
- To publish a correction, open the chapter discussion, choose **Chapter update**, and post the corrected step. The latest active update also appears near the top of the lesson. Edit the chapter HTML in Git for permanent changes to its original text.
- **Accounts** lets administrators send private warnings, ban or restore access, remove accounts and promote students. The owner can also manage other administrators and remove their privileges. Banning revokes active sessions immediately. Deleting an account clears its authored content while preserving other people's replies.
- The navigation badge counts unread warnings. New warnings appear on navigation, when returning to the tab, or within a minute on an active signed-in page. Open **Notifications** to read or mark them as read.
- Each signed-in profile lists its own posts across chapters and can like a post or reopen its thread. Profile pictures are cropped to 96 × 96 and stored as RGB pixels. Only a newly encoded PNG is served publicly.

## Storage and security

The [database plan](community-plan.html) describes capacity and visibility. Turso stores users, hashed sessions, chapter posts, votes, notifications, pictures and short-lived rate counters. Per-user pictures occupy 27 KiB each plus database overhead. Original study assets remain static. To monitor usage, open the database's Turso dashboard.

Credentials travel between the Vercel function and Turso over HTTPS. The browser only calls its own site's API. Passwords use salted scrypt. Sessions expire after seven days, with only token digests stored in the database and an HttpOnly, Secure, SameSite cookie in production. Data-changing requests require a same-origin JSON request. The API checks roles on the server, binds SQL parameters and enforces upload and posting limits. The static build publishes only reader-facing files. The local development database is excluded from Git and Vercel.

Vercel provides automatic DDoS mitigation. Monitor **Firewall** and **Usage** for traffic the platform still serves. During an active attack, enable **Attack Mode** in the Vercel Firewall dashboard. The application has an in-memory burst limit per connection address on each function instance and database-backed limits for sign-ins, registration, posts, votes and picture changes. A campus sharing an IP can reach these limits. [Vercel DDoS mitigation](https://vercel.com/docs/vercel-firewall/ddos-mitigation) · [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

## Run locally

Use Node.js 24. The project uses Node's built-in libraries and requires no package installation.

```sh
node scripts/dev.mjs
node --test tests/*.test.mjs
node scripts/build.mjs
```

The development server listens on `http://127.0.0.1:3000` and stores data in `.local/atlas.sqlite`. For a local owner, put a disposable development password in a private `.env.local` file as `ATLAS_ADMIN_PASSWORD` and start with `node --env-file=.env.local scripts/dev.mjs`. Local development uses SQLite. Production uses Turso's [parameterized HTTP API](https://docs.turso.tech/sdk/http/reference). Only the server needs a database credential.
