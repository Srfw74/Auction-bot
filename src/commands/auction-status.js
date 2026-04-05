const { SlashCommandBuilder } = require("discord.js");
const { buildStatusEmbed } = require("../utils/embeds");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("auction-status")
    .setDescription("View auction status")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    ),

  async execute(interaction, { auctionService }) {
    await interaction.deferReply();
    const auctionId = interaction.options.getString("auction_id", true);
    const auction = await auctionService.getAuctionById(auctionId);
    await interaction.editReply({ embeds: [buildStatusEmbed(auction)] });
  }
};
