const { SlashCommandBuilder } = require("discord.js");
const { EmbedBuilder } = require("discord.js");

function formatPlayerRef(playerId) {
  return playerId.startsWith("SIMUSER_") ? playerId : `<@${playerId}>`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("list")
    .setDescription("List all auction players with sold/unsold/available status")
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

    const statusByPlayer = new Map();

    for (const sold of auction.soldPlayers) {
      if (sold.soldToBuyer) {
        statusByPlayer.set(
          sold.playerId,
          `Sold to ${formatPlayerRef(sold.soldToBuyer)} for ${sold.price}`
        );
      } else {
        statusByPlayer.set(sold.playerId, "Unsold");
      }
    }

    if (auction.currentPlayer && !statusByPlayer.has(auction.currentPlayer)) {
      statusByPlayer.set(auction.currentPlayer, "In current bidding");
    }

    for (const playerId of auction.playersPool) {
      if (!statusByPlayer.has(playerId)) {
        statusByPlayer.set(playerId, "Available");
      }
    }

    const lines = [...statusByPlayer.entries()].map(
      ([playerId, status], idx) => `${idx + 1}. ${formatPlayerRef(playerId)} - ${status}`
    );

    const listText = lines.length ? lines.join("\n") : "No players found in this auction.";

    await interaction.editReply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xaa0000)
          .setTitle("Auction Player List")
          .setDescription("Complete player ledger with current sale status.")
          .addFields({
            name: "Players",
            value: listText.length > 1024 ? `${listText.slice(0, 1000)}\n...truncated` : listText
          })
          .setFooter({ text: "Production Ledger View" })
          .setTimestamp(new Date())
      ]
    });
  }
};
