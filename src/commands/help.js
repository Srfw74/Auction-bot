const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder().setName("help").setDescription("Show complete auction bot guide"),

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(0xffffff)
      .setTitle("Auction Bot Help")
      .setDescription("Complete workflow and command guide for multi-auction mode.")
      .addFields(
        {
          name: "1) Create Auction",
          value:
            "/auction-create number_of_buyers:<n> base_amount:<amount> buyer_budget:<optional> team_player_limit:<optional> voice_channel:<optional>\nThis returns an Auction ID. Keep this ID for all next actions.",
          inline: false
        },
        {
          name: "2) Assign Buyers",
          value:
            "/assign-buyer auction_id:<id> user:@user team:<optional T1/T2...>\nIf team is omitted, next open team is used.\n/remove-buyer auction_id:<id> team:T1 to unassign.",
          inline: false
        },
        {
          name: "3) Player Pool",
          value:
            "Players in configured voice channel are monitored from creation/config time. Buyers are excluded from player pool automatically. Unsold players are re-queued until every team reaches the configured player cap.",
          inline: false
        },
        {
          name: "4) Start and Bid",
          value:
            "/auction-start auction_id:<id>\nBids are text-based in the same channel. Assigned buyers type numeric bids (multiple of 10).\nInvalid non-multiple bids are rejected with a warning.",
          inline: false
        },
        {
          name: "5) Round Timing",
          value:
            "After last valid bid: Going Once (3s) -> Going Twice (3s) -> Sold/Unsold -> Team snapshot -> Next player. If there are no bids yet, the first Going Once starts after 5 seconds.",
          inline: false
        },
        {
          name: "6) Utility Commands",
          value:
            "/auction-status auction_id:<id>\n/list auction_id:<id>\n/end-bid auction_id:<id>\n/next-player auction_id:<id>\n/auction-end auction_id:<id>",
          inline: false
        }
      )
      .setFooter({ text: "Auction Bot Guide" })
      .setTimestamp(new Date());

    await interaction.editReply({ embeds: [embed] });
  }
};
