const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");

function buildBidActionRows() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("bid_inc_100").setLabel("+100").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("bid_inc_500").setLabel("+500").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("bid_inc_1000").setLabel("+1000").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("bid_custom").setLabel("Custom Bid").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("next_bid_admin")
        .setLabel("Skip Bid (Admin)")
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId("end_auction_admin")
        .setLabel("End Auction (Admin)")
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

module.exports = {
  buildBidActionRows
};
