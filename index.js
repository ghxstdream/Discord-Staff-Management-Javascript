/*
 * Staff Management Bot
 * Created by @.ghxstdream
 *
 * Commands: /promote  /infract  /retire  /loa_request
 * Setup: fill in .env, run `npm install`, then `npm start`. See README.md.
 */

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const {
  Client,
  GatewayIntentBits,
  AttachmentBuilder,
  Events,
  MessageFlags,
  Routes,
  SlashCommandBuilder,
  InteractionContextType,
  PermissionFlagsBits,
} = require('discord.js');

/* ============================== CONFIG ============================== */

const clean = (value) => {
  const str = (value ?? '').toString().trim();
  return str.length ? str : null;
};

// Banner links: trims stray quotes/brackets/spaces and makes sure it's an http(s) link.
const cleanUrl = (value) => {
  const str = clean(value)?.replace(/^["'<\s]+|[>"'\s]+$/g, '');
  if (!str) return null;
  if (!/^https?:\/\//i.test(str)) {
    console.warn(`[config] Ignoring banner "${str.slice(0, 40)}": it must start with http:// or https://`);
    return null;
  }
  return str;
};

const env = process.env;
const roleList = (value) => (clean(value) ?? '').split(',').map((id) => id.trim()).filter(Boolean);

const config = {
  token: clean(env.bot_token),
  clientId: clean(env.client_id),
  highrankRoleId: clean(env.highrank_role_id),
  // Role IDs allowed to use each command (comma separated). Blank = fall back to the high rank role.
  roles: {
    promote: roleList(env.promote_roles),
    infract: roleList(env.infract_roles),
    retire: roleList(env.retire_roles),
    loa_request: roleList(env.loa_request_roles), // blank = everyone
    loa_manage: roleList(env.loa_manage_roles), // who can press Accept / Deny
  },
  banners: {
    big: cleanUrl(env.big_banner_url),
    footer: cleanUrl(env.footer_banner_url),
    promotion: cleanUrl(env.promotion_banner_url),
    infraction: cleanUrl(env.infraction_banner_url),
    retirement: cleanUrl(env.retirement_banner_url),
    loa_request: cleanUrl(env.loa_request_banner_url),
    audit_log: cleanUrl(env.audit_log_banner_url),
  },
  channels: {
    promotion: clean(env.promotion_channel_id),
    infraction: clean(env.infraction_channel_id),
    retirement: clean(env.retirement_channel_id),
    loa_request: clean(env.loa_request_channel_id),
  },
};

if (!config.token || !config.clientId) {
  console.error('[config] bot_token and client_id must be filled in inside your .env file.');
  process.exit(1);
}

/* ============================ MESSAGE LAYOUTS ============================
 * Edit the wording below freely. Keep the {{placeholders}} as they are.
 * Banner images are controlled from .env (first gallery = top, last = footer).
 * ====================================================================== */

const sep = (id) => ({ type: 14, id, spacing: 1, divider: true });
const gallery = (id) => ({ type: 12, id, items: [{ media: { url: '' }, description: null, spoiler: false }] });
const text = (id, content) => ({ type: 10, id, content });
const layout = (parts) => ({
  components: [{ type: 17, id: 1, accent_color: null, components: parts, spoiler: false }],
  flags: 32768,
});
const standard = (title, fields) =>
  layout([gallery(2), sep(3), text(4, title), sep(5), text(6, fields), sep(7), gallery(8)]);

const TEMPLATES = {
  // {{mention}} {{rank}} {{reason}}
  promotion: standard(
    '# Staff Promotion\n> -# Congratulations {{mention}}! After a discussion with the high ranking team, we have decided to issue a promotion! Thank you for your dedication toward the server.',
    '**Username:** {{mention}}\n**New Rank:** {{rank}}\n**Reason:** {{reason}}'
  ),

  // {{mention}} {{punishment}} {{reason}}
  infraction: standard(
    '# Staff Infraction\n> -# Hello {{mention}}. After a discussion with the high ranking team, we have decided to issue an infraction upon you. If you feel as this was a mistake, you may open a support ticket to appeal this.',
    '**Username:** {{mention}}\n**Punishment:** {{punishment}}\n**Reason:** {{reason}}'
  ),

  // {{mention}} {{retirement_message}}
  retirement: standard(
    '# Retirement\n> -# On behalf of the staff team, we wish you farewell. Thank you for your dedication toward the server and hard work. We wish you the best of luck in the journey ahead of you.',
    '**Username:** {{mention}}\n**Retirement Message:** {{retirement_message}}'
  ),

  // {{highrank}} {{mention}} {{length}} {{reason}} {{user_id}}  (keep the button custom_ids!)
  loa_request: layout([
    gallery(2),
    sep(3),
    text(4, '# LOA Request\n{{highrank}} {{mention}}'),
    sep(5),
    text(6, '**Username:** {{mention}}\n**Length:** {{length}}\n**Reason:** {{reason}}'),
    sep(7),
    {
      type: 1,
      id: 8,
      components: [
        { type: 2, id: 9, custom_id: 'loa:accept:{{user_id}}', style: 3, label: 'Accept Request' },
        { type: 2, id: 10, custom_id: 'loa:deny:{{user_id}}', style: 4, label: 'Deny Request' },
      ],
    },
    sep(11),
    gallery(12),
  ]),

  // {{message}}  (the DM sent to the user)
  audit_log: layout([gallery(2), sep(3), text(4, '# Audit Log'), text(6, '{{message}}'), sep(7), gallery(12)]),
};

/* ============================ TEMPLATE ENGINE ============================ */

/* ============================ BANNER LOADER ============================
 * Banners are downloaded once at startup and uploaded with each message, so they
 * keep working even if the link later expires or blocks Discord's image proxy.
 * If a download fails, the bot falls back to linking the image directly.
 * ====================================================================== */

const bannerCache = new Map(); // url -> { buffer, ext }
const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

function expiredNote(url) {
  try {
    const ex = new URL(url).searchParams.get('ex');
    if (ex && parseInt(ex, 16) * 1000 < Date.now()) {
      return ' (this Discord attachment link has EXPIRED. Re-upload the image or use a permanent image host)';
    }
  } catch {}
  return '';
}

async function loadBanners() {
  const urls = [...new Set(Object.values(config.banners).filter(Boolean))];
  for (const url of urls) {
    const label = url.length > 70 ? `${url.slice(0, 67)}...` : url;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; StaffBot)' },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}${expiredNote(url)}`);
      const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const ext = IMAGE_TYPES[type];
      if (!ext) throw new Error(`not a direct image link (the link returned "${type || 'unknown'}")`);
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length > 8 * 1024 * 1024) throw new Error('image is larger than 8 MB');
      bannerCache.set(url, { buffer, ext });
      console.log(`[banners] OK      ${label}`);
    } catch (err) {
      console.warn(`[banners] FAILED  ${label}\n          -> ${err.message}. Falling back to a direct link.`);
    }
  }
}

const clone = (obj) => JSON.parse(JSON.stringify(obj));
const fill = (str, vars) => str.replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? ''));

function fillAll(components, vars) {
  for (const c of components) {
    if (typeof c.content === 'string') c.content = fill(c.content, vars);
    if (typeof c.custom_id === 'string') c.custom_id = fill(c.custom_id, vars);
    if (Array.isArray(c.components)) fillAll(c.components, vars);
  }
}

// First gallery = top banner, last = footer. A banner with no URL is removed
// (along with its neighbouring divider) so the message never breaks.
function applyBanners(container, topUrl, footerUrl, files) {
  const list = container.components;
  const galleries = list.map((c, i) => (c.type === 12 ? i : -1)).filter((i) => i >= 0);
  const topIdx = galleries[0];
  const footIdx = galleries[galleries.length - 1];
  const drop = new Set();

  const handle = (idx, url, dividerIdx, slot) => {
    if (url) {
      const cached = bannerCache.get(url);
      if (cached) {
        const name = `banner-${slot}.${cached.ext}`;
        list[idx].items[0].media.url = `attachment://${name}`;
        files.push(new AttachmentBuilder(cached.buffer, { name }));
      } else {
        list[idx].items[0].media.url = url;
      }
    } else {
      drop.add(idx);
      if (list[dividerIdx]?.type === 14) drop.add(dividerIdx);
    }
  };

  handle(topIdx, topUrl, topIdx + 1, 'top');
  handle(footIdx, footerUrl, footIdx - 1, 'footer');
  container.components = list.filter((_, i) => !drop.has(i));
}

function buildMessage(name, vars = {}) {
  const template = clone(TEMPLATES[name]);
  const container = template.components[0];
  const files = [];
  applyBanners(container, config.banners[name] || config.banners.big, config.banners.footer, files);
  fillAll(container.components, vars);
  return { components: template.components, flags: template.flags, files };
}

/* ============================== HELPERS ============================== */

// Administrators can always use everything. Otherwise the member needs one of the roles
// set for that command in .env. If none are set, the high rank role is used instead
// (except loa_request, where blank means everyone).
function canUse(member, key) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const allowed = config.roles[key];
  if (allowed.length) return allowed.some((id) => member.roles.cache.has(id));
  if (key === 'loa_request') return true;
  return Boolean(config.highrankRoleId && member.roles.cache.has(config.highrankRoleId));
}

async function requireRole(interaction, key) {
  if (canUse(interaction.member, key)) return true;
  await interaction.reply({ content: "❌ You don't have permission to use this.", flags: MessageFlags.Ephemeral });
  return false;
}

async function getChannel(client, id) {
  if (!id) return null;
  const channel = await client.channels.fetch(id).catch(() => null);
  return channel && channel.isTextBased() ? channel : null;
}

async function sendAuditDM(user, guild, message) {
  try {
    await user.send(buildMessage('audit_log', { message: `${message}\n\n-# Sent from ${guild.name}` }));
    return true;
  } catch {
    return false;
  }
}

// Shared flow: post in the channel, DM the user, confirm to the staff member.
async function issue(interaction, { template, target, vars, dm = null, allowedMentions }) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const channel = await getChannel(interaction.client, config.channels[template]);
  if (!channel) {
    return interaction.editReply(`❌ The **${template}** channel isn't set up yet. Add its ID to your .env file.`);
  }

  try {
    await channel.send({
      ...buildMessage(template, vars),
      allowedMentions: allowedMentions ?? { users: [target.id] },
    });
  } catch (err) {
    console.error('[issue] Failed to post message:', err);
    return interaction.editReply("❌ I couldn't post in that channel. Check that I can view and send messages there.");
  }

  let note = '';
  if (dm) {
    const delivered = await sendAuditDM(target, interaction.guild, dm);
    note = delivered ? ' Audit log DM sent.' : " ⚠️ I couldn't DM them (their DMs are closed).";
  }
  return interaction.editReply(`✅ Posted in ${channel}.${note}`);
}

/* ============================== COMMANDS ============================== */

const commands = [
  {
    data: new SlashCommandBuilder()
      .setName('promote')
      .setDescription('Promote a staff member.')
      .setContexts(InteractionContextType.Guild)
      .addUserOption((o) => o.setName('user').setDescription('The staff member being promoted').setRequired(true))
      .addRoleOption((o) => o.setName('new_rank').setDescription('Their new rank').setRequired(true))
      .addStringOption((o) =>
        o.setName('reason').setDescription('Reason for the promotion').setRequired(true).setMaxLength(1000)
      ),
    async execute(interaction) {
      if (!(await requireRole(interaction, 'promote'))) return;
      const user = interaction.options.getUser('user', true);
      const role = interaction.options.getRole('new_rank', true);
      const reason = interaction.options.getString('reason', true);

      await issue(interaction, {
        template: 'promotion',
        target: user,
        vars: { mention: `<@${user.id}>`, rank: `<@&${role.id}>`, reason },
        dm: `You have received a **promotion** to **${role.name}** due to: ${reason}`,
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('infract')
      .setDescription('Issue an infraction to a staff member.')
      .setContexts(InteractionContextType.Guild)
      .addUserOption((o) => o.setName('user').setDescription('The staff member being infracted').setRequired(true))
      .addStringOption((o) =>
        o.setName('reason').setDescription('Reason for the infraction').setRequired(true).setMaxLength(1000)
      )
      .addStringOption((o) =>
        o.setName('punishment').setDescription('The punishment being issued').setRequired(true).setMaxLength(300)
      ),
    async execute(interaction) {
      if (!(await requireRole(interaction, 'infract'))) return;
      const user = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason', true);
      const punishment = interaction.options.getString('punishment', true);

      await issue(interaction, {
        template: 'infraction',
        target: user,
        vars: { mention: `<@${user.id}>`, reason, punishment },
        dm: `You have received an **infraction** due to: ${reason}\n**Punishment:** ${punishment}`,
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('retire')
      .setDescription('Retire a staff member.')
      .setContexts(InteractionContextType.Guild)
      .addUserOption((o) => o.setName('user').setDescription('The staff member retiring').setRequired(true))
      .addStringOption((o) =>
        o.setName('retirement_message').setDescription('Farewell message').setRequired(true).setMaxLength(1000)
      ),
    async execute(interaction) {
      if (!(await requireRole(interaction, 'retire'))) return;
      const user = interaction.options.getUser('user', true);
      const message = interaction.options.getString('retirement_message', true);

      await issue(interaction, {
        template: 'retirement',
        target: user,
        vars: { mention: `<@${user.id}>`, retirement_message: message },
        dm: `Your **retirement** from the staff team has been recorded.\n**Message:** ${message}`,
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('loa_request')
      .setDescription('Submit a Leave of Absence request.')
      .setContexts(InteractionContextType.Guild)
      .addUserOption((o) => o.setName('user').setDescription('The staff member going on leave').setRequired(true))
      .addStringOption((o) =>
        o.setName('length').setDescription('How long you will be away (e.g. 2 weeks)').setRequired(true).setMaxLength(100)
      )
      .addStringOption((o) =>
        o.setName('reason').setDescription('Reason for the leave').setRequired(true).setMaxLength(1000)
      ),
    async execute(interaction) {
      if (!(await requireRole(interaction, 'loa_request'))) return;
      const user = interaction.options.getUser('user', true);
      const length = interaction.options.getString('length', true);
      const reason = interaction.options.getString('reason', true);

      // Staff can request for themselves; only loa_manage roles can file one for someone else.
      if (user.id !== interaction.user.id && !canUse(interaction.member, 'loa_manage')) {
        return interaction.reply({
          content: '❌ You can only submit an LOA request for yourself.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const roleId = config.highrankRoleId;
      await issue(interaction, {
        template: 'loa_request',
        target: user,
        vars: {
          highrank: roleId ? `<@&${roleId}>` : '',
          mention: `<@${user.id}>`,
          user_id: user.id,
          length,
          reason,
        },
        allowedMentions: { users: [user.id], roles: roleId ? [roleId] : [] },
      });
    },
  },
];

/* ========================== LOA ACCEPT / DENY ========================== */

// Discord adds extra fields to media when a message is read back; keep only what we need.
function cleanComponents(list, attachmentNames = new Set()) {
  const toRef = (url) => {
    try {
      const name = decodeURIComponent(new URL(url).pathname.split('/').pop());
      return attachmentNames.has(name) ? `attachment://${name}` : url;
    } catch {
      return url;
    }
  };
  return list.map((c) => {
    const out = { ...c };
    if (c.type === 12) {
      out.items = c.items.map((i) => ({
        media: { url: toRef(i.media.url) },
        description: i.description ?? null,
        spoiler: Boolean(i.spoiler),
      }));
    }
    if (Array.isArray(c.components)) out.components = cleanComponents(c.components, attachmentNames);
    return out;
  });
}

async function handleLoaButton(interaction) {
  const [, action, userId] = interaction.customId.split(':');
  const accepted = action === 'accept';

  if (!canUse(interaction.member, 'loa_manage')) {
    return interaction.reply({ content: "❌ You don't have permission to do that.", flags: MessageFlags.Ephemeral });
  }

  await interaction.deferUpdate();

  // Read the live message so the buttons can be swapped for a status line.
  const raw = await interaction.client.rest.get(Routes.channelMessage(interaction.channelId, interaction.message.id));
  const container = raw.components?.find((c) => c.type === 17);
  const rowIndex = container ? container.components.findIndex((c) => c.type === 1) : -1;
  if (rowIndex === -1) return; // already handled

  const row = container.components[rowIndex];
  container.components[rowIndex] = {
    type: 10,
    id: row.id,
    content: `**Status:** ${accepted ? '✅ Accepted' : '❌ Denied'} by <@${interaction.user.id}>`,
  };

  await interaction.editReply({
    components: cleanComponents(raw.components, new Set((raw.attachments ?? []).map((a) => a.filename))),
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
  });

  // Let the requester know.
  const user = await interaction.client.users.fetch(userId).catch(() => null);
  if (!user) return;
  const delivered = await sendAuditDM(
    user,
    interaction.guild,
    `Your **LOA request** has been **${accepted ? 'accepted' : 'denied'}** by ${interaction.user.username}.`
  );
  if (!delivered) {
    await interaction.followUp({
      content: `⚠️ I couldn't DM <@${userId}> (their DMs are closed).`,
      flags: MessageFlags.Ephemeral,
      allowedMentions: { parse: [] },
    });
  }
}

/* ================================ BOT ================================ */

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const commandMap = new Map(commands.map((c) => [c.data.name, c]));

client.once(Events.ClientReady, async (c) => {
  console.log(`[bot] Logged in as ${c.user.tag}`);
  try {
    await c.application.commands.set(commands.map((cmd) => cmd.data.toJSON()));
    console.log(`[bot] Registered ${commands.length} slash commands.`);
  } catch (err) {
    console.error('[bot] Failed to register slash commands:', err);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      await commandMap.get(interaction.commandName)?.execute(interaction);
    } else if (interaction.isButton() && interaction.customId.startsWith('loa:')) {
      await handleLoaButton(interaction);
    }
  } catch (err) {
    console.error('[interaction error]', err);
    const content = '❌ Something went wrong while running that.';
    try {
      if (interaction.deferred || interaction.replied) await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
      else await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    } catch {}
  }
});

process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err));

loadBanners().then(() => client.login(config.token));
