# Discord-Staff-Management-Javascript
Free release for a Discord Staff Management bot fully built in JavaScript. 4 commands: /retire /promote /infract /loa-request. Enjoy!

# Staff Management Bot

Hello! Thanks for purchasing a package created by **@.ghxstdream**. 💜

This bot handles the four things every staff team needs: **promotions, infractions, retirements and LOA requests**. Each one posts a clean, styled message in the channel you choose, and the affected staff member also gets a private "Audit Log" DM. LOA requests come with **Accept / Deny** buttons for your high rank team.

---

## What's in the package

```
staff-management-bot/
├── index.js        <- the whole bot
├── package.json    <- dependencies
├── .env            <- your token, banners, channel + role IDs
└── README.md       <- you are here
```

---

## Commands

| Command | Options | Who can use it |
| --- | --- | --- |
| `/promote` | `user` `new_rank` `reason` | `promote_roles` |
| `/infract` | `user` `reason` `punishment` | `infract_roles` |
| `/retire` | `user` `retirement_message` | `retire_roles` |
| `/loa_request` | `user` `length` `reason` | `loa_request_roles` (blank = anyone). Only `loa_manage_roles` can file for others. |

**Who can use what** is controlled in `.env`. Server Administrators can always use everything.

| Setting | Controls | If left blank |
| --- | --- | --- |
| `promote_roles` | Who can run `/promote` | `highrank_role_id` |
| `infract_roles` | Who can run `/infract` | `highrank_role_id` |
| `retire_roles` | Who can run `/retire` | `highrank_role_id` |
| `loa_manage_roles` | Who can press Accept / Deny on LOAs and file an LOA for someone else | `highrank_role_id` |
| `loa_request_roles` | Who can run `/loa_request` | Everyone |

Put one role ID, or several separated by commas (e.g. `123,456`). For example, you could let your Admin role run `/infract` and `/retire` while letting Moderators use `/promote`.

**How it works**

1. A staff member runs a command.
2. The bot posts the styled message in the matching channel and pings the user.
3. The user gets an **Audit Log** DM. If their DMs are closed, you'll be told.
4. For `/loa_request`, your `highrank_role_id` role is pinged. When someone with `loa_manage_roles` presses **Accept** or **Deny**, the buttons are replaced with the result and the requester is DMed.

---

## Setup

### 1. Requirements
- [Node.js](https://nodejs.org) **18 or newer** (20+ recommended)

### 2. Create your bot
1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) and click **New Application**.
2. On **General Information**, copy the **Application ID**. This is your `client_id`.
3. Open the **Bot** tab, click **Reset Token**, and copy it. This is your `bot_token`. **Never share it with anyone.**
4. No privileged intents are needed. Leave them off.

### 3. Invite the bot
Open this link in your browser (replace `YOUR_CLIENT_ID`):

```
https://discord.com/oauth2/authorize?client_id=YOUR_CLIENT_ID&scope=bot%20applications.commands&permissions=3072
```

Make sure the bot can **View Channel** and **Send Messages** in the channels you pick below.

### 4. Fill in `.env`
Open `.env` in any text editor. Don't put spaces around the `=` and don't wrap values in quotes. Lines starting with `//` are just notes and are ignored.

```
// Important Stuff Here:
bot_token=YOUR_BOT_TOKEN
client_id=YOUR_APPLICATION_ID

// Image Links
big_banner_url=https://...
footer_banner_url=https://...

// Optional Banner URLs
promotion_banner_url=
infraction_banner_url=
retirement_banner_url=
loa_request_banner_url=
audit_log_banner_url=

// Server Setup (right click -> Copy ID):
highrank_role_id=
promotion_channel_id=
infraction_channel_id=
retirement_channel_id=
loa_request_channel_id=

// Command Permissions (role IDs, separate several with commas)
// Leave blank to fall back to highrank_role_id. Admins can always use everything.
promote_roles=
infract_roles=
retire_roles=
loa_manage_roles=
// Who can submit /loa_request (blank = everyone):
loa_request_roles=
```

**Images**
- `big_banner_url`: the image at the top of every message.
- `footer_banner_url`: the image at the bottom of every message.
- Optional banner URLs: leave blank to use the big banner. Fill one in to give that message type its own top banner.
- Leave an image blank and that banner is simply left out.

> ⚠️ **Image tip:** links copied from Discord attachments **expire after a while**, which makes your banners disappear. Upload your images to a permanent host (like Imgur) and use a direct link ending in `.png` / `.jpg` / `.gif`.

**Server setup**
Turn on **Developer Mode** in Discord (User Settings → Advanced), then right-click a role or channel and choose **Copy ID**. You can point several message types at the same channel if you'd like.

### 5. Install and start
Open a terminal in the bot folder and run:

```
npm install
npm start
```

You should see `Logged in as ...` and `Registered 4 slash commands.` The commands will then show up when you type `/` in your server.

To keep the bot online 24/7, host it on a VPS or bot host and run it with something like [pm2](https://pm2.keymetrics.io): `pm2 start index.js --name staff-bot`.

---

## Customizing the messages

Open `index.js` and find the **MESSAGE LAYOUTS** section. You can change the wording freely. Keep the `{{placeholders}}` as they are, since the bot swaps them for real values:

| Message | Placeholders |
| --- | --- |
| `promotion` | `{{mention}}` `{{rank}}` `{{reason}}` |
| `infraction` | `{{mention}}` `{{punishment}}` `{{reason}}` |
| `retirement` | `{{mention}}` `{{retirement_message}}` |
| `loa_request` | `{{highrank}}` `{{mention}}` `{{length}}` `{{reason}}` `{{user_id}}` |
| `audit_log` | `{{message}}` |

Please leave the button `custom_id`s in `loa_request` alone, since the buttons need them to work. Banner images are controlled from `.env`.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Commands don't appear | Make sure you invited the bot with the `applications.commands` scope, then restart it. Give Discord a minute, and refresh with `Ctrl+R`. |
| "The ___ channel isn't set up yet" | Add that channel's ID to `.env`. |
| "I couldn't post in that channel" | Give the bot **View Channel** + **Send Messages** there. |
| Banners are missing | Check the link is public, direct, and not an expired Discord link. |
| "I couldn't DM them" | That user has DMs closed. The message still posted in the channel. |
| Only admins can run commands | Set `highrank_role_id` (or the per-command role settings) in `.env`. |
| Bot exits immediately | `bot_token` or `client_id` is empty in `.env`. |

---

## Support

Questions or need something changed? Message **@.ghxstdream** on Discord. Custom work and commissions are open.

Please don't resell or redistribute this package. Thanks for supporting my work! ✨
