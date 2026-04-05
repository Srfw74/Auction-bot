const { SlashCommandBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("join-auction")
    .setDescription("Join auction as a player in the pool")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    ),

  async execute(interaction, { auctionService }) {
    await interaction.deferReply({ ephemeral: true });
    const auctionId = interaction.options.getString("auction_id", true);
    await auctionService.joinAuction({ auctionId, userId: interaction.user.id });
    await interaction.editReply("You were added to the auction player pool.");
  }
};
