const { SlashCommandBuilder } = require("discord.js");
const { buildLiveAuctionEmbed } = require("../utils/embeds");
const { postLiveAuctionMessage } = require("../utils/liveMessage");

function buildBuyerPingText(auction) {
  const mentions = [...new Set(auction.buyers.map((buyer) => buyer.userId).filter(Boolean))]
    .map((userId) => `<@${userId}>`)
    .join(" ");
  return mentions || null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("auction-start")
    .setDescription("Start the live auction")
    .addStringOption((option) =>
      option
        .setName("auction_id")
        .setDescription("Auction ID from /auction-create")
        .setRequired(true)
    ),

  async execute(interaction, { auctionService, refreshLiveAuction }) {
    await interaction.deferReply({ ephemeral: true });
    const auctionId = interaction.options.getString("auction_id", true);

    const latestAuction = await auctionService.getAuctionById(auctionId);
    let loadedFromVoiceCount = 0;
    if (latestAuction.voiceChannelId) {
      const voiceChannel = await interaction.guild.channels.fetch(latestAuction.voiceChannelId).catch(() => null);
      if (!voiceChannel) {
        throw new Error("Configured voice channel no longer exists.");
      }

      // Refresh member cache and derive VC participants from live voice states.
      await interaction.guild.members.fetch().catch(() => null);

      let memberIds = [...interaction.guild.members.cache.values()]
        .filter((member) => !member.user.bot && member.voice?.channelId === voiceChannel.id)
        .map((member) => member.id);

      if (!memberIds.length) {
        memberIds = [...voiceChannel.members.values()]
          .filter((member) => !member.user.bot)
          .map((member) => member.id);
      }

      loadedFromVoiceCount = memberIds.length;

      if (!loadedFromVoiceCount && !latestAuction.playersPool.length) {
        throw new Error(
          `No non-bot members found in <#${voiceChannel.id}>. Join that VC first, then run /auction-start again.`
        );
      }

      await auctionService.addPlayersToPool({ auctionId, userIds: memberIds });
    }

    const auction = await auctionService.startAuction({ auctionId });
    await postLiveAuctionMessage({
      channel: interaction.channel,
      auction,
      payload: {
        content: buildBuyerPingText(auction),
        embeds: [buildLiveAuctionEmbed(auction)]
      },
      auctionService
    });

    auctionService.scheduleAutoEnd(auction, async () => {
      await refreshLiveAuction({ auctionId, channel: interaction.channel, autoEnd: true });
    });

    await interaction.editReply(
      `Auction ${auctionId} started. Bids are now text-based in this channel (numbers only, multiples of 10). Players loaded from VC: ${loadedFromVoiceCount}.`
    );
  }
};
