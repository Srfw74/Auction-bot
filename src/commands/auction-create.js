const { SlashCommandBuilder, ChannelType, EmbedBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("auction-create")
    .setDescription("Create an auction")
    .addIntegerOption((option) =>
      option
        .setName("number_of_buyers")
        .setDescription("How many buyer teams")
        .setRequired(true)
        .setMinValue(1)
    )
    .addIntegerOption((option) =>
      option
        .setName("base_amount")
        .setDescription("Starting base amount for each player")
        .setRequired(true)
        .setMinValue(1)
    )
    .addIntegerOption((option) =>
      option
        .setName("buyer_budget")
        .setDescription("Initial budget per buyer team")
        .setRequired(false)
        .setMinValue(1)
    )
    .addIntegerOption((option) =>
      option
        .setName("team_player_limit")
        .setDescription("Max players per buyer team (default 3)")
        .setRequired(false)
        .setMinValue(1)
    )
    .addChannelOption((option) =>
      option
        .setName("voice_channel")
        .setDescription("Voice channel used to auto-pick players at auction start")
        .addChannelTypes(ChannelType.GuildVoice)
        .setRequired(false)
    ),

  async execute(interaction, { auctionService }) {
    await interaction.deferReply({ ephemeral: true });
    const numberOfBuyers = interaction.options.getInteger("number_of_buyers", true);
    const baseAmount = interaction.options.getInteger("base_amount", true);
    const buyerBudget = interaction.options.getInteger("buyer_budget", false);
    const teamPlayerLimit = interaction.options.getInteger("team_player_limit", false) || 3;
    const voiceChannel = interaction.options.getChannel("voice_channel", false);

    const auction = await auctionService.createAuction({
      guildId: interaction.guildId,
      numberOfBuyers,
      baseAmount,
      buyerBudget,
      maxPlayersPerTeam: teamPlayerLimit,
      voiceChannelId: voiceChannel ? voiceChannel.id : null
    });

    let initialVoiceCount = 0;
    if (voiceChannel) {
      await interaction.guild.members.fetch().catch(() => null);
      const memberIds = [...interaction.guild.members.cache.values()]
        .filter((member) => !member.user.bot && member.voice?.channelId === voiceChannel.id)
        .map((member) => member.id);

      initialVoiceCount = memberIds.length;
      await auctionService.syncPlayersPoolExact({ auctionId: auction._id, userIds: memberIds });
    }

    const publicEmbed = new EmbedBuilder()
      .setColor(0xaa0000)
      .setTitle("Auction Created!")
      .setDescription(
        `A new auction has been created.\nAuction ID: **${auction._id}**\nBase amount: **${auction.baseAmount}**\n` +
          `Voice channel source: ${voiceChannel ? `<#${voiceChannel.id}>` : "Not configured"}\n` +
          `Players per team: **${auction.maxPlayersPerTeam}**`
      )
      .setFooter({ text: "Auction Bot" })
      .setTimestamp(new Date());

    await interaction.channel.send({ embeds: [publicEmbed] });

    // Ephemeral confirmation
    await interaction.editReply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xaa0000)
          .setTitle("Auction Created")
          .setDescription(
            `Auction created and announced publicly. Use Auction ID **${auction._id}** when starting it. Current members loaded: ${initialVoiceCount}. Team cap: ${auction.maxPlayersPerTeam}.`
          )
          .setFooter({ text: "Auction Bot" })
          .setTimestamp(new Date())
      ]
    });
  }
};
