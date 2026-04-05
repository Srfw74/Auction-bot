const { SlashCommandBuilder } = require("discord.js");
const config = require("../config");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("remove-buyer")
    .setDescription("Remove a user from a buyer team")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("team")
        .setDescription("Team name such as T1 or Team1")
        .setRequired(true)
    ),

  async execute(interaction, { auctionService }) {
    await interaction.deferReply({ ephemeral: true });
    const auctionId = interaction.options.getString("auction_id", true);
    const teamName = interaction.options.getString("team", true);

    const auction = await auctionService.getAuctionById(auctionId);
    const buyer = await auctionService.removeBuyer({ auctionId, teamName });

    if (buyer.userId && config.buyerRoleId) {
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

    await interaction.editReply(`Removed buyer owner from ${buyer.name}.`);
  }
};
