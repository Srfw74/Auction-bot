module.exports = {
  name: "voiceStateUpdate",
  async execute(oldState, newState, context) {
    try {
      const guildId = newState.guild?.id || oldState.guild?.id;
      const member = newState.member || oldState.member;
      if (!guildId || !member || member.user?.bot) {
        return;
      }

      const nextChannelId = newState.channelId || null;
      const auctions = await context.auctionService.getAuctionsByGuild(guildId).catch(() => []);

      for (const auction of auctions) {
        if (!auction.voiceChannelId || auction.isJoinLocked || auction.endedAt) {
          continue;
        }

        await context.auctionService.syncPlayerVoiceState({
          auctionId: auction._id,
          userId: member.id,
          channelId: nextChannelId
        });
      }
    } catch (err) {
      console.error("voiceStateUpdate sync error:", err.message);
    }
  }
};
