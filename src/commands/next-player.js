const { SlashCommandBuilder } = require("discord.js");
const { buildLiveAuctionEmbed } = require("../utils/embeds");
const { buildBidActionRows } = require("../utils/components");
const { upsertLiveAuctionMessage } = require("../utils/liveMessage");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("next-player")
    .setDescription("Move auction to next player")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    ),

  async execute(interaction, { auctionService, refreshLiveAuction }) {
    await interaction.deferReply({ ephemeral: true });
    const auctionId = interaction.options.getString("auction_id", true);

    const auction = await auctionService.moveToNextPlayer({ auctionId });

    await upsertLiveAuctionMessage({
      channel: interaction.channel,
      auction,
      payload: { embeds: [buildLiveAuctionEmbed(auction)], components: buildBidActionRows() },
      auctionService
    });

    auctionService.scheduleAutoEnd(auction, async () => {
      await refreshLiveAuction({ auctionId, channel: interaction.channel, autoEnd: true });
    });

    await interaction.editReply(`Now auctioning <@${auction.currentPlayer}>.`);
  }
};
