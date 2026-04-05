const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("end-bid")
    .setDescription("End current bid and sell player")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    ),

  async execute(interaction, { closeBidAndAdvance }) {
    await interaction.deferReply({ ephemeral: true });
    const auctionId = interaction.options.getString("auction_id", true);

    const { sold, nextAuction } = await closeBidAndAdvance({
      auctionId,
      channel: interaction.channel
    });

    await interaction.editReply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xaa0000)
          .setTitle("Bid Closed")
          .setDescription(
            sold.soldToBuyer
              ? `<@${sold.playerId}> sold to <@${sold.soldToBuyer}> for ${sold.price}.`
              : `<@${sold.playerId}> had no bids and is unsold.`
          )
          .addFields({
            name: "Next Player",
            value: nextAuction ? `<@${nextAuction.currentPlayer}>` : "No players left",
            inline: false
          })
          .setTimestamp(new Date())
      ]
    });
  }
};
