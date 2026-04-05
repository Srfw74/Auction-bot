const { buildLiveAuctionEmbed } = require("../utils/embeds");
const { upsertLiveAuctionMessage } = require("../utils/liveMessage");

function buildBuyerPingText(auction) {
  const mentions = [...new Set(auction.buyers.map((buyer) => buyer.userId).filter(Boolean))]
    .map((userId) => `<@${userId}>`)
    .join(" ");
  return mentions || null;
}

module.exports = {
  name: "clientReady",
  once: true,
  async execute(client, context) {
    console.log(`Logged in as ${client.user.tag}`);

    try {
      for (const guild of client.guilds.cache.values()) {
        const auctions = await context.auctionService.getAuctionsByGuild(guild.id).catch(() => []);

        for (const auction of auctions) {
          if (auction?.voiceChannelId && !auction.isJoinLocked && !auction.endedAt) {
            await guild.members.fetch().catch(() => null);
            const memberIds = [...guild.members.cache.values()]
              .filter((member) => !member.user.bot && member.voice?.channelId === auction.voiceChannelId)
              .map((member) => member.id);

            await context.auctionService.syncPlayersPoolExact({ auctionId: auction._id, userIds: memberIds });
          }

          if (!auction.isActive || !auction.liveChannelId) {
            continue;
          }

          const liveChannel = await guild.channels.fetch(auction.liveChannelId).catch(() => null);
          if (!liveChannel || !liveChannel.isTextBased()) {
            continue;
          }

          await upsertLiveAuctionMessage({
            channel: liveChannel,
            auction,
            payload: {
              content: buildBuyerPingText(auction),
              embeds: [buildLiveAuctionEmbed(auction)]
            },
            auctionService: context.auctionService
          });

          context.auctionService.scheduleAutoEnd(auction, async () => {
            await context.refreshLiveAuction({ auctionId: auction._id, channel: liveChannel, autoEnd: true });
          });
        }
      }
    } catch (err) {
      console.error("Startup VC sync failed:", err.message);
    }
  }
};
