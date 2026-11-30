require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");

const {
  DISCORD_TOKEN,
  CLIENT_ID,
  GUILD_ID,
  SUPPORT_ROLE_ID,
  TICKET_CATEGORY_ID,
} = process.env;

if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
  throw new Error(
    "Please set DISCORD_TOKEN, CLIENT_ID, and GUILD_ID in your environment variables."
  );
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

function isTicketStaff(interaction) {
  return Boolean(
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels) ||
      (SUPPORT_ROLE_ID && interaction.member?.roles?.cache?.has(SUPPORT_ROLE_ID)) ||
      (process.env.DEV_ROLE_ID &&
        interaction.member?.roles?.cache?.has(process.env.DEV_ROLE_ID))
  );
}

function ticketControls(claimed = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket:claim")
      .setLabel(claimed ? "Ticket claimed" : "Claim ticket")
      .setEmoji("🙋")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(claimed),
    new ButtonBuilder()
      .setCustomId("ticket:move")
      .setLabel("Move category")
      .setEmoji("📁")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("ticket:close")
      .setLabel("Close ticket")
      .setEmoji("🔒")
      .setStyle(ButtonStyle.Danger)
  );
}

function closeTicketControl() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket:close")
      .setLabel("Close ticket")
      .setEmoji("🔒")
      .setStyle(ButtonStyle.Danger)
  );
}

const commands = [
  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Shows the bot's latency."),

  new SlashCommandBuilder()
    .setName("kick")
    .setDescription("Kick a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(option =>
      option.setName("user").setDescription("Member to kick").setRequired(true)
    )
    .addStringOption(option =>
      option.setName("reason").setDescription("Reason for the kick")
    ),

  new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Ban a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(option =>
      option.setName("user").setDescription("Member to ban").setRequired(true)
    )
    .addStringOption(option =>
      option.setName("reason").setDescription("Reason for the ban")
    ),

  new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("Timeout a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option =>
      option.setName("user").setDescription("Member to timeout").setRequired(true)
    )
    .addIntegerOption(option =>
      option
        .setName("minutes")
        .setDescription("Timeout duration in minutes (1–40320)")
        .setMinValue(1)
        .setMaxValue(40320)
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName("reason").setDescription("Reason for the timeout")
    ),

  new SlashCommandBuilder()
    .setName("clear")
    .setDescription("Delete recent messages in this channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(option =>
      option
        .setName("amount")
        .setDescription("Number of messages to delete (1–100)")
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("serverinfo")
    .setDescription("Show information about this server."),

  new SlashCommandBuilder()
    .setName("userinfo")
    .setDescription("Show information about a user.")
    .addUserOption(option =>
      option.setName("user").setDescription("User to look up")
    ),

  new SlashCommandBuilder()
    .setName("staff")
    .setDescription("Add or remove the configured staff role.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option
        .setName("action")
        .setDescription("Choose whether to add or remove the staff role")
        .setRequired(true)
        .addChoices(
          { name: "Add staff role", value: "add" },
          { name: "Remove staff role", value: "remove" }
        )
    )
    .addUserOption(option =>
      option.setName("user").setDescription("Member to update").setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("say")
    .setDescription("Post a message in an approved channel. Admins only.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option =>
      option
        .setName("channel")
        .setDescription("Approved channel where the bot should post")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("message")
        .setDescription("Message for the bot to post")
        .setMaxLength(2000)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("ticket-panel")
    .setDescription("Posts the ticket panel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder()
    .setName("bug-panel")
    .setDescription("Posts the software problem report panel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
].map(command => command.toJSON());

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);

  await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), {
    body: commands,
  });

  console.log("Slash commands registered.");
}

client.once("ready", () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
  try {
    // Slash commands
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "ping") {
        return interaction.reply({
          content: `Pong! ${Math.round(client.ws.ping)} ms`,
          ephemeral: true,
        });
      }

      const reason =
        interaction.options.getString("reason") || "No reason provided.";

      if (interaction.commandName === "kick") {
        const user = interaction.options.getUser("user");
        const member = await interaction.guild.members.fetch(user.id);

        if (!member.kickable) {
          return interaction.reply({
            content:
              "I cannot kick that member. Check my role position and permissions.",
            ephemeral: true,
          });
        }

        await member.kick(reason);
        return interaction.reply({
          content: `Kicked ${user.tag}. Reason: ${reason}`,
        });
      }

      if (interaction.commandName === "ban") {
        const user = interaction.options.getUser("user");
        const member = await interaction.guild.members
          .fetch(user.id)
          .catch(() => null);

        if (member && !member.bannable) {
          return interaction.reply({
            content:
              "I cannot ban that member. Check my role position and permissions.",
            ephemeral: true,
          });
        }

        await interaction.guild.members.ban(user.id, { reason });
        return interaction.reply({
          content: `Banned ${user.tag}. Reason: ${reason}`,
        });
      }

      if (interaction.commandName === "timeout") {
        const user = interaction.options.getUser("user");
        const minutes = interaction.options.getInteger("minutes");
        const member = await interaction.guild.members.fetch(user.id);

        if (!member.moderatable) {
          return interaction.reply({
            content:
              "I cannot timeout that member. Check my role position and permissions.",
            ephemeral: true,
          });
        }

        await member.timeout(minutes * 60 * 1000, reason);
        return interaction.reply({
          content: `Timed out ${user.tag} for ${minutes} minutes. Reason: ${reason}`,
        });
      }

      if (interaction.commandName === "clear") {
        const amount = interaction.options.getInteger("amount");

        if (
          !interaction.channel.isTextBased() ||
          !interaction.channel.bulkDelete
        ) {
          return interaction.reply({
            content: "This command can only be used in a text channel.",
            ephemeral: true,
          });
        }

        const deleted = await interaction.channel.bulkDelete(amount, true);
        return interaction.reply({
          content: `Deleted ${deleted.size} recent messages.`,
          ephemeral: true,
        });
      }

      if (interaction.commandName === "serverinfo") {
        const guild = interaction.guild;
        await guild.fetch();

        return interaction.reply({
          content:
            `**${guild.name}**\n` +
            `Server ID: ${guild.id}\n` +
            `Members: ${guild.memberCount}\n` +
            `Created: <t:${Math.floor(guild.createdTimestamp / 1000)}:D>`,
        });
      }

      if (interaction.commandName === "userinfo") {
        const user =
          interaction.options.getUser("user") || interaction.user;
        const member = await interaction.guild.members
          .fetch(user.id)
          .catch(() => null);
        const joined = member?.joinedTimestamp
          ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>`
          : "Not a server member";

        return interaction.reply({
          content:
            `**${user.tag}**\n` +
            `User ID: ${user.id}\n` +
            `Account created: <t:${Math.floor(user.createdTimestamp / 1000)}:D>\n` +
            `Joined this server: ${joined}`,
        });
      }

      if (interaction.commandName === "staff") {
        if (
          !interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
          )
        ) {
          return interaction.reply({
            content: "Only server administrators can use this command.",
            ephemeral: true,
          });
        }

        if (!process.env.STAFF_ROLE_ID) {
          return interaction.reply({
            content: "Set STAFF_ROLE_ID in the hosting panel first.",
            ephemeral: true,
          });
        }

        const action = interaction.options.getString("action");
        const user = interaction.options.getUser("user");
        const member = await interaction.guild.members.fetch(user.id);
        const role = await interaction.guild.roles.fetch(
          process.env.STAFF_ROLE_ID
        );

        if (!role) {
          return interaction.reply({
            content: "The configured staff role was not found.",
            ephemeral: true,
          });
        }

        if (action === "add") {
          await member.roles.add(role);
          return interaction.reply({
            content: `Added the staff role to ${user.tag}.`,
          });
        }

        await member.roles.remove(role);
        return interaction.reply({
          content: `Removed the staff role from ${user.tag}.`,
        });
      }

      if (interaction.commandName === "say") {
        if (
          !interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
          )
        ) {
          return interaction.reply({
            content: "Only server administrators can use this command.",
            ephemeral: true,
          });
        }

        const allowedChannels = (process.env.SAY_ALLOWED_CHANNEL_IDS || "")
          .split(",")
          .map(id => id.trim())
          .filter(Boolean);

        const channel = interaction.options.getChannel("channel");
        const message = interaction.options.getString("message");

        if (!allowedChannels.includes(channel.id)) {
          return interaction.reply({
            content: "That channel is not on the approved channel list.",
            ephemeral: true,
          });
        }

        await channel.send({
          content: message,
          allowedMentions: { parse: [] },
        });

        return interaction.reply({
          content: `Message posted in ${channel}.`,
          ephemeral: true,
        });
      }

      if (interaction.commandName === "ticket-panel") {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("ticket:open")
            .setLabel("Open a ticket")
            .setEmoji("🎫")
            .setStyle(ButtonStyle.Success)
        );

        return interaction.reply({
          content: "Click the button below to open a support ticket.",
          components: [row],
        });
      }

      if (interaction.commandName === "bug-panel") {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("bug:open")
            .setLabel("Report a software problem")
            .setEmoji("🐛")
            .setStyle(ButtonStyle.Primary)
        );

        return interaction.reply({
          content: "Found a software problem? Submit a report here.",
          components: [row],
        });
      }

      return;
    }

    // Open the bug-report modal
    if (interaction.isButton() && interaction.customId === "bug:open") {
      const modal = new ModalBuilder()
        .setCustomId("bug:submit")
        .setTitle("Report a software problem");

      const softwareInput = new TextInputBuilder()
        .setCustomId("software")
        .setLabel("Software name")
        .setStyle(TextInputStyle.Short)
        .setMaxLength(100)
        .setRequired(true);

      const versionInput = new TextInputBuilder()
        .setCustomId("version")
        .setLabel("Version or platform")
        .setStyle(TextInputStyle.Short)
        .setMaxLength(100)
        .setRequired(false);

      const titleInput = new TextInputBuilder()
        .setCustomId("summary")
        .setLabel("Short problem summary")
        .setStyle(TextInputStyle.Short)
        .setMaxLength(100)
        .setRequired(true);

      const detailsInput = new TextInputBuilder()
        .setCustomId("details")
        .setLabel("What happened? Include reproduction steps.")
        .setStyle(TextInputStyle.Paragraph)
        .setMaxLength(1500)
        .setRequired(true);

      const expectedInput = new TextInputBuilder()
        .setCustomId("expected")
        .setLabel("What did you expect to happen?")
        .setStyle(TextInputStyle.Paragraph)
        .setMaxLength(1000)
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(softwareInput),
        new ActionRowBuilder().addComponents(versionInput),
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(detailsInput),
        new ActionRowBuilder().addComponents(expectedInput)
      );

      return interaction.showModal(modal);
    }

    // Submit a bug report
    if (
      interaction.isModalSubmit() &&
      interaction.customId === "bug:submit"
    ) {
      const forumId = process.env.BUG_FORUM_CHANNEL_ID;
      const forum =
        forumId && interaction.guild
          ? await interaction.guild.channels.fetch(forumId).catch(() => null)
          : null;

      if (!forum || forum.type !== ChannelType.GuildForum) {
        return interaction.reply({
          content: "The bug report forum is not configured correctly.",
          ephemeral: true,
        });
      }

      await interaction.deferReply({ ephemeral: true });

      const software = interaction.fields.getTextInputValue("software");
      const version =
        interaction.fields.getTextInputValue("version") || "Not provided";
      const summary = interaction.fields.getTextInputValue("summary");
      const details = interaction.fields.getTextInputValue("details");
      const expected =
        interaction.fields.getTextInputValue("expected") || "Not provided";

      const reportButtons = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`bug:fixed:${interaction.user.id}`)
          .setLabel("Mark fixed")
          .setEmoji("✅")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`bug:moreinfo:${interaction.user.id}`)
          .setLabel("Ask reporter for more information")
          .setStyle(ButtonStyle.Secondary)
      );

      const reportText =
        `**Reported by:** <@${interaction.user.id}>\n` +
        `**Software:** ${software}\n` +
        `**Version/platform:** ${version}\n` +
        `**Summary:** ${summary}\n\n` +
        `**Details and reproduction steps:**\n${details}\n\n` +
        `**Expected result:**\n${expected}`;

      const safeSummary = summary.replace(/[\r\n]/g, " ").slice(0, 80);
      const post = await forum.threads.create({
        name: `Open: ${safeSummary || "Report"}`.slice(0, 100),
        message: {
          content: reportText,
          components: [reportButtons],
          allowedMentions: { users: [interaction.user.id] },
        },
        reason: `Software report submitted by ${interaction.user.tag}`,
      });

      return interaction.editReply(
        `Your report has been submitted: ${post.url}`
      );
    }

    // Mark a bug report as fixed
    if (
      interaction.isButton() &&
      interaction.customId.startsWith("bug:fixed:")
    ) {
      const isAdmin = interaction.memberPermissions?.has(
        PermissionFlagsBits.Administrator
      );
      const isDeveloper =
        process.env.DEV_ROLE_ID &&
        interaction.member?.roles?.cache?.has(process.env.DEV_ROLE_ID);

      if (!isAdmin && !isDeveloper) {
        return interaction.reply({
          content: "Only developers or administrators can mark reports as fixed.",
          ephemeral: true,
        });
      }

      const channel = interaction.channel;

      await interaction.update({
        content:
          `${interaction.message.content}\n\n` +
          `✅ **Status: Fixed** — marked by <@${interaction.user.id}>.`,
        components: [],
        allowedMentions: { users: [] },
      });

      if (channel?.setName) {
        const newName = channel.name
          .replace(/^Open:\s*/, "Fixed: ")
          .slice(0, 100);
        await channel.setName(newName).catch(console.error);
      }

      if (channel?.setArchived) {
        await channel
          .setArchived(true, "Report marked as fixed")
          .catch(console.error);
      }

      return;
    }

    // Create a follow-up ticket requesting more information
    if (
      interaction.isButton() &&
      interaction.customId.startsWith("bug:moreinfo:")
    ) {
      const isAdmin = interaction.memberPermissions?.has(
        PermissionFlagsBits.Administrator
      );
      const isDeveloper =
        process.env.DEV_ROLE_ID &&
        interaction.member?.roles?.cache?.has(process.env.DEV_ROLE_ID);

      if (!isAdmin && !isDeveloper) {
        return interaction.reply({
          content:
            "Only developers or administrators can request more information.",
          ephemeral: true,
        });
      }

      const reporterId = interaction.customId.split(":")[2];
      const guild = interaction.guild;

      if (!guild) {
        return interaction.reply({
          content: "This action can only be used in a server.",
          ephemeral: true,
        });
      }

      const channels = await guild.channels.fetch();
      const existingTicket = channels.find(
        channel =>
          channel?.type === ChannelType.GuildText &&
          channel.topic === `ticket-owner:${reporterId}`
      );

      if (existingTicket) {
        return interaction.reply({
          content: `That reporter already has an open ticket: ${existingTicket}`,
          ephemeral: true,
        });
      }

      const reporter = await guild.members
        .fetch(reporterId)
        .catch(() => null);

      if (!reporter) {
        return interaction.reply({
          content: "The reporter is no longer a member of this server.",
          ephemeral: true,
        });
      }

      const permissionOverwrites = [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: reporterId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
          ],
        },
        {
          id: client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ManageChannels,
          ],
        },
      ];

      if (SUPPORT_ROLE_ID) {
        permissionOverwrites.push({
          id: SUPPORT_ROLE_ID,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        });
      }

      const safeUsername =
        reporter.user.username
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, "")
          .slice(0, 20) || "user";

      const ticket = await guild.channels.create({
        name: `ticket-${safeUsername}`,
        type: ChannelType.GuildText,
        topic: `ticket-owner:${reporterId}`,
        parent: TICKET_CATEGORY_ID || undefined,
        permissionOverwrites,
        reason: `Follow-up ticket for software report by ${reporter.user.tag}`,
      });

      await ticket.send({
        content:
          `<@${reporterId}>\n` +
          `The developers need more information about your software report: ${interaction.channel.url}\n` +
          "Please reply here with any additional details.",
        components: [closeTicketControl()],
        allowedMentions: { users: [reporterId] },
      });

      return interaction.reply({
        content: `Follow-up ticket created: ${ticket}`,
        ephemeral: true,
      });
    }

    // Claim a normal support ticket. This only updates the ticket message;
    // it deliberately does not change channel permission overwrites.
    if (interaction.isButton() && interaction.customId === "ticket:claim") {
      const channel = interaction.channel;
      if (!channel?.topic?.startsWith("ticket-owner:")) {
        return interaction.reply({
          content: "This channel is not a ticket.",
          ephemeral: true,
        });
      }

      if (!isTicketStaff(interaction)) {
        return interaction.reply({
          content: "Only support staff can claim tickets.",
          ephemeral: true,
        });
      }

      const alreadyClaimed = interaction.message.content.match(
        /\n\n📌 \*\*Claimed by:\*\* <@\d+>\.?$/
      );
      if (alreadyClaimed) {
        return interaction.reply({
          content: "This ticket has already been claimed.",
          ephemeral: true,
        });
      }

      return interaction.update({
        content:
          `${interaction.message.content}\n\n` +
          `📌 **Claimed by:** <@${interaction.user.id}>`,
        components: [ticketControls(true)],
        allowedMentions: { users: [interaction.user.id] },
      });
    }

    // Show available category destinations for a ticket.
    if (interaction.isButton() && interaction.customId === "ticket:move") {
      const channel = interaction.channel;
      if (!channel?.topic?.startsWith("ticket-owner:")) {
        return interaction.reply({
          content: "This channel is not a ticket.",
          ephemeral: true,
        });
      }

      if (!isTicketStaff(interaction)) {
        return interaction.reply({
          content: "Only support staff can move tickets.",
          ephemeral: true,
        });
      }

      const categories = (await interaction.guild.channels.fetch())
        .filter(category => category?.type === ChannelType.GuildCategory)
        .first(25);

      if (!categories.length) {
        return interaction.reply({
          content: "There are no categories available in this server.",
          ephemeral: true,
        });
      }

      const menu = new StringSelectMenuBuilder()
        .setCustomId("ticket:move-category")
        .setPlaceholder("Choose a category for this ticket")
        .addOptions(
          categories.map(category => ({
            label: category.name.slice(0, 100),
            value: category.id,
            description:
              category.id === channel.parentId ? "Current category" : undefined,
          }))
        );

      return interaction.reply({
        content: "Choose the category to move this ticket into:",
        components: [new ActionRowBuilder().addComponents(menu)],
        ephemeral: true,
      });
    }

    // Apply the selected category without syncing/replacing channel permissions.
    if (
      interaction.isStringSelectMenu() &&
      interaction.customId === "ticket:move-category"
    ) {
      const channel = interaction.channel;
      if (!channel?.topic?.startsWith("ticket-owner:")) {
        return interaction.reply({
          content: "This channel is not a ticket.",
          ephemeral: true,
        });
      }

      if (!isTicketStaff(interaction)) {
        return interaction.reply({
          content: "Only support staff can move tickets.",
          ephemeral: true,
        });
      }

      const categoryId = interaction.values[0];
      const category = await interaction.guild.channels.fetch(categoryId);
      if (!category || category.type !== ChannelType.GuildCategory) {
        return interaction.update({
          content: "That category could not be found.",
          components: [],
        });
      }

      await channel.setParent(category.id, {
        lockPermissions: false,
        reason: `Ticket moved by ${interaction.user.tag}`,
      });

      return interaction.update({
        content: `Ticket moved to **${category.name}**. Existing channel permissions were kept.`,
        components: [],
      });
    }

    if (!interaction.isButton()) return;

    // Open a support ticket
    if (interaction.customId === "ticket:open") {
      const guild = interaction.guild;
      const user = interaction.user;

      if (!guild) {
        return interaction.reply({
          content: "Tickets can only be opened in a server.",
          ephemeral: true,
        });
      }

      const channels = await guild.channels.fetch();
      const existingTicket = channels.find(
        channel =>
          channel?.type === ChannelType.GuildText &&
          channel.topic === `ticket-owner:${user.id}`
      );

      if (existingTicket) {
        return interaction.reply({
          content: `You already have an open ticket: ${existingTicket}`,
          ephemeral: true,
        });
      }

      const permissionOverwrites = [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
          ],
        },
        {
          id: client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ManageChannels,
          ],
        },
      ];

      if (SUPPORT_ROLE_ID) {
        permissionOverwrites.push({
          id: SUPPORT_ROLE_ID,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        });
      }

      const safeUsername =
        user.username.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20) ||
        "user";

      const channel = await guild.channels.create({
        name: `ticket-${safeUsername}`,
        type: ChannelType.GuildText,
        topic: `ticket-owner:${user.id}`,
        parent: TICKET_CATEGORY_ID || undefined,
        permissionOverwrites,
        reason: `Ticket opened by ${user.tag}`,
      });

      const supportRoleMention = SUPPORT_ROLE_ID
        ? `<@&${SUPPORT_ROLE_ID}>`
        : "";

      await channel.send({
        content:
          `${user} ${supportRoleMention}\n` +
          "Please describe your issue. The support team will reply here.",
        components: [ticketControls()],
        allowedMentions: {
          users: [user.id],
          roles: SUPPORT_ROLE_ID ? [SUPPORT_ROLE_ID] : [],
        },
      });

      return interaction.reply({
        content: `Your ticket has been created: ${channel}`,
        ephemeral: true,
      });
    }

    // Close a support ticket
    if (interaction.customId === "ticket:close") {
      const channel = interaction.channel;

      const ticketOwnerId = channel?.topic?.startsWith("ticket-owner:")
        ? channel.topic.slice("ticket-owner:".length)
        : null;

      const isTicketOwner = ticketOwnerId === interaction.user.id;
      const isModerator = interaction.memberPermissions?.has(
        PermissionFlagsBits.ManageChannels
      );

      if (!isTicketOwner && !isModerator) {
        return interaction.reply({
          content:
            "Only the ticket owner or a moderator can close this ticket.",
          ephemeral: true,
        });
      }

      await interaction.reply({
        content: "This ticket will be deleted in 5 seconds.",
        ephemeral: true,
      });

      setTimeout(() => {
        channel
          .delete(`Ticket closed by ${interaction.user.tag}`)
          .catch(console.error);
      }, 5000);
    }
  } catch (error) {
    console.error(error);

    const errorMessage =
      "Something went wrong. Please check the bot's permissions and configuration.";

    if (interaction.deferred || interaction.replied) {
      await interaction
        .followUp({ content: errorMessage, ephemeral: true })
        .catch(() => {});
    } else {
      await interaction
        .reply({ content: errorMessage, ephemeral: true })
        .catch(() => {});
    }
  }
});

registerCommands()
  .then(() => client.login(DISCORD_TOKEN))
  .catch(console.error);
