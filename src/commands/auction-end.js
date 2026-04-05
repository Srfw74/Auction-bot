const { SlashCommandBuilder } = require("discord.js");
const { EmbedBuilder } = require("discord.js");
const { getLiveAuctionMessage } = require("../utils/liveMessage");
const { buildRoundCompleteEmbed } = require("../utils/embeds");
const config = require("../config");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("auction-end")
    .setDescription("End auction and store results")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    ),

  async execute(interaction, { auctionService }) {
    await interaction.deferReply();
    const auctionId = interaction.options.getString("auction_id", true);

    const { auction, results } = await auctionService.endAuction({ auctionId });

    const liveChannel = auction.liveChannelId
      ? await interaction.guild.channels.fetch(auction.liveChannelId).catch(() => interaction.channel)
      : interaction.channel;

    const liveMessage = await getLiveAuctionMessage({ channel: liveChannel, auction });
    if (liveMessage) {
      await liveMessage.edit({ components: [] });
    }

    // Send final teams embed
    const finalTeamsEmbed = buildRoundCompleteEmbed(auction, {
      playerId: auction.currentPlayer || auction.soldPlayers[auction.soldPlayers.length - 1]?.playerId,
      soldToBuyer: auction.currentBidder || auction.soldPlayers[auction.soldPlayers.length - 1]?.soldToBuyer,
      teamName: auction.currentBidder ? auction.buyers.find(b => b.userId === auction.currentBidder)?.name : "Unsold",
      price: auction.currentBid || auction.soldPlayers[auction.soldPlayers.length - 1]?.price || 0
    });
    
    await interaction.channel.send({ embeds: [finalTeamsEmbed] });

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle("Auction Ended")
      .setDescription("Final results have been saved to AuctionResults.")
      .addFields(
        { name: "Auction Id", value: `${results.auctionId}`, inline: true },
        { name: "Sold Players", value: `${auction.soldPlayers.length}`, inline: true },
        { name: "Total Players", value: `${results.totalPlayers}`, inline: true }
      )
      .setTimestamp(new Date());

    await interaction.editReply({ embeds: [embed] });

    if (config.buyerRoleId) {
      for (const buyer of auction.buyers) {
        if (!buyer.userId) {
          continue;
        }

        const stillBuyer = await auctionService.isUserBuyerInOtherAuction({
          guildId: interaction.guildId,
          userId: buyer.userId,
          excludeAuctionId: auction._id
        });

        if (!stillBuyer) {
          const member = await interaction.guild.members.fetch(buyer.userId).catch(() => null);
          await member?.roles.remove(config.buyerRoleId).catch(() => null);
        }
      }
    }
  }
};
