const { SlashCommandBuilder, ChannelType, EmbedBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("auction-config")
    .setDescription("Configure auction runtime settings")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    )
    .addChannelOption((option) =>
      option
        .setName("voice_channel")
        .setDescription("Voice channel used to auto-load players at /auction-start")
        .addChannelTypes(ChannelType.GuildVoice)
        .setRequired(true)
    ),

  async execute(interaction, { auctionService }) {
    await interaction.deferReply({ ephemeral: true });

    const auctionId = interaction.options.getString("auction_id", true);
    const voiceChannel = interaction.options.getChannel("voice_channel", true);
    await interaction.guild.members.fetch().catch(() => null);
    const memberIds = [...interaction.guild.members.cache.values()]
      .filter((member) => !member.user.bot && member.voice?.channelId === voiceChannel.id)
      .map((member) => member.id);

    const auction = await auctionService.updateAuctionConfig({
      auctionId,
      voiceChannelId: voiceChannel.id
    });
    await auctionService.syncPlayersPoolExact({ auctionId, userIds: memberIds });

    await interaction.editReply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xaa0000)
          .setTitle("Auction Configuration Updated")
          .setDescription("Auction voice channel has been configured successfully. VC sync is now active.")
          .addFields(
            { name: "Auction ID", value: `${auction._id}`, inline: true },
            { name: "Voice Channel", value: `<#${voiceChannel.id}>`, inline: true },
            { name: "Players Loaded", value: `${memberIds.length}`, inline: true }
          )
          .setTimestamp(new Date())
      ]
    });
  }
};
