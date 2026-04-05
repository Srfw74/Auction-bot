const { buildLiveAuctionEmbed } = require("../utils/embeds");
const { postLiveAuctionMessage } = require("../utils/liveMessage");

function buildBuyerPingText(auction) {
  const mentions = [...new Set(auction.buyers.map((buyer) => buyer.userId).filter(Boolean))]
    .map((userId) => `<@${userId}>`)
    .join(" ");
  return mentions || null;
}

module.exports = {
  name: "messageCreate",
  async execute(message, context) {
    try {
      if (!message.guild || message.author.bot) {
        return;
      }

      const content = String(message.content || "").trim();
      if (!/^\d+$/.test(content)) {
        return;
      }

      console.log(
        `[BidDetect] guild=${message.guild.id} channel=${message.channel.id} user=${message.author.id} content=${content}`
      );

      const auction = await context.auctionService
        .getActiveAuctionByChannel({ guildId: message.guild.id, channelId: message.channel.id })
        .catch(() => null);

      if (!auction) {
        console.log("[BidDetect] No active auction in this channel.");
        return;
      }

      const amount = Number(content);
      if (!Number.isFinite(amount) || amount <= 0) {
        console.log(`[BidDetect] Ignored invalid numeric amount=${content}`);
        return;
      }

      if (amount % 10 !== 0) {
        console.log(`[BidDetect] Rejected non-multiple-of-10 bid amount=${amount} user=${message.author.id}`);
        await message.channel.send(`<@${message.author.id}> bid can only be multiple of 10 $`);
        return;
      }

      try {
        const updatedAuction = await context.auctionService.placeCustomBid({
          auctionId: auction._id,
          bidderUserId: message.author.id,
          amount
        });

        context.auctionService.invalidateCloseCycle(updatedAuction._id);

        await postLiveAuctionMessage({
          channel: message.channel,
          auction: updatedAuction,
          payload: {
            content: buildBuyerPingText(updatedAuction),
            embeds: [buildLiveAuctionEmbed(updatedAuction)]
          },
          auctionService: context.auctionService
        });

        try {
          await message.react("✅");
        } catch (reactErr) {
          console.error("[BidDetect] Failed to react to bid message:", reactErr.message);
        }

        console.log(
          `[BidDetect] Accepted bid amount=${amount} user=${message.author.id} auction=${updatedAuction._id}`
        );

        // Check if all teams are filled and auction should auto-finish
        const allTeamsFilled = updatedAuction.buyers.every((buyer) => buyer.players.length >= updatedAuction.maxPlayersPerTeam);
        const playersLeft = updatedAuction.playersPool.length + updatedAuction.unsoldPlayers.length + (updatedAuction.currentPlayer ? 1 : 0);
        
        if (allTeamsFilled && playersLeft === 0) {
          console.log(`[BidDetect] All teams filled, auto-finishing auction=${updatedAuction._id}`);
          try {
            // Don't call through context since it may not have this method
            const { endAuction } = require("../commands/auction-end");
            // Instead trigger the end via service
            await context.auctionService.endAuction({ auctionId: updatedAuction._id });
            const finalEmbed = require("../utils/embeds").buildRoundCompleteEmbed(updatedAuction, {
              playerId: updatedAuction.currentPlayer,
              soldToBuyer: updatedAuction.currentBidder,
              teamName: updatedAuction.buyers.find(b => b.userId === updatedAuction.currentBidder)?.name || "Unknown",
              price: updatedAuction.currentBid
            });
            await message.channel.send({ embeds: [finalEmbed] });
          } catch (autoEndErr) {
            console.error("[BidDetect] Auto-end failed:", autoEndErr.message);
          }
        } else {
          context.auctionService.scheduleAutoEnd(updatedAuction, async () => {
            await context.refreshLiveAuction({ auctionId: updatedAuction._id, channel: message.channel, autoEnd: true });
          });
        }
      } catch (err) {
        console.log(`[BidDetect] Bid rejected user=${message.author.id} amount=${amount} reason=${err.message}`);
        
        // React with ❌ to indicate bid rejection
        try {
          await message.react("❌");
        } catch (reactErr) {
          console.error("[BidDetect] Failed to react with ❌:", reactErr.message);
        }
        
        await message.channel.send(`<@${message.author.id}> ${err.message}`);
      }
    } catch (err) {
      console.error("messageCreate bid error:", err.message);
    }
  }
};
