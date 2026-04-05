const { SlashCommandBuilder } = require("discord.js");
const config = require("../config");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("assign-buyer")
    .setDescription("Assign a Discord user to a buyer team")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    )
    .addUserOption((option) =>
      option.setName("user").setDescription("User to assign as buyer owner").setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("team")
        .setDescription("Team name (for example T1). Leave empty to use the next open team.")
        .setRequired(false)
    ),

  async execute(interaction, { auctionService }) {
    await interaction.deferReply({ ephemeral: true });
    const auctionId = interaction.options.getString("auction_id", true);
    const user = interaction.options.getUser("user", true);
    const teamName = interaction.options.getString("team", false);

    if (user.bot) {
      throw new Error("Buyer owners must be non-bot users.");
    }

    const buyer = await auctionService.assignBuyer({
      auctionId,
      userId: user.id,
      teamName
    });

    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (member && config.buyerRoleId) {
      await member.roles.add(config.buyerRoleId).catch(() => null);
    }

    await interaction.editReply(`Assigned ${user.tag} to ${buyer.name}.`);
  }
};
