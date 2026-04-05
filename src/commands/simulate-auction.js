const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");

// Returns a random integer multiple of 10 between min and max (inclusive)
function randomInt10(min, max) {
  const min10 = Math.ceil(min / 10);
  const max10 = Math.floor(max / 10);
  return (Math.floor(Math.random() * (max10 - min10 + 1)) + min10) * 10;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("simulate-auction")
    .setDescription("Simulate a full auction with fake players for testing"),

  async execute(interaction, { auctionService }) {
    await interaction.deferReply();
    const guildId = interaction.guildId;
    const channel = interaction.channel;
    const baseAmount = 100;
    const buyerBudget = 10000;
    const numPlayers = 6;
    const numBuyers = 3;

    // 1. Create auction
    const auction = await auctionService.createAuction({
      guildId,
      numberOfBuyers: numBuyers,
      baseAmount,
      buyerBudget
    });
    const auctionId = auction._id;

    // 2. Add fake players
    const fakePlayers = [];
    for (let i = 1; i <= numPlayers; i++) {
      const fakeId = `SIMUSER_${i}`;
      fakePlayers.push(fakeId);
      await auctionService.joinAuction({ auctionId, userId: fakeId });
    }

    // 3. Assign buyers from fake players
    for (let i = 0; i < numBuyers; i++) {
      const buyerName = `Team${i + 1}`;
      await auctionService.assignBuyer({
        auctionId,
        userId: fakePlayers[i],
        teamName: buyerName
      });
    }

    // 4. Start auction
    let currentAuction = await auctionService.startAuction({ auctionId });
    await channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor(0xaa0000)
          .setTitle("Auction Simulation Started")
          .setDescription(`Simulated auction with ${numPlayers} players and ${numBuyers} buyers.`)
          .setFooter({ text: "Auction Bot" })
          .setTimestamp(new Date())
      ]
    });

    // 5. Simulate bidding and selling for each player
    while (currentAuction.currentPlayer) {
      const playerId = currentAuction.currentPlayer;
      let bid = baseAmount;
      let highestBidder = null;
      let highestBid = bid;
      let bidSteps = randomInt10(2, 5);
      for (let step = 0; step < bidSteps; step++) {
        // Pick a random buyer
        const buyerIdx = randomInt10(0, numBuyers - 1);
        const buyerId = fakePlayers[buyerIdx];
        const increment = randomInt10(100, 1000);
        bid += increment;
        try {
          currentAuction = await auctionService.placeCustomBid({
            auctionId,
            bidderUserId: buyerId,
            amount: bid
          });
          highestBidder = buyerId;
          highestBid = bid;
          await channel.send({
            embeds: [
              new EmbedBuilder()
                .setColor(0xaa0000)
                .setTitle("Simulated Bid")
                .setDescription(`<@${buyerId}> bids ${bid} for <@${playerId}> (Simulated, real auctions use buttons)`)
                .setFooter({ text: "Auction Bot" })
                .setTimestamp(new Date())
            ]
          });
        } catch (e) {
          // Ignore failed bids (budget, etc.)
        }
      }
      // Going once, going twice, sold!
      await channel.send({ embeds: [new EmbedBuilder().setColor(0xaa0000).setTitle("Going once...")] });
      await new Promise(r => setTimeout(r, 2000));
      await channel.send({ embeds: [new EmbedBuilder().setColor(0xaa0000).setTitle("Going twice...")] });
      await new Promise(r => setTimeout(r, 2000));
      await channel.send({ embeds: [new EmbedBuilder().setColor(0xaa0000).setTitle("Sold!")] });
      await new Promise(r => setTimeout(r, 500));
      // Green embed for sold
      if (highestBidder) {
        await channel.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0x2ecc71)
              .setTitle("Player Sold!")
              .setDescription(`<@${playerId}> is sold to <@${highestBidder}> for $${highestBid}`)
              .setFooter({ text: "Auction Bot" })
              .setTimestamp(new Date())
          ]
        });
      } else {
        await channel.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xe74c3c)
              .setTitle("No Bids")
              .setDescription(`<@${playerId}> received no valid bids.`)
              .setFooter({ text: "Auction Bot" })
              .setTimestamp(new Date())
          ]
        });
      }
      await auctionService.endCurrentBid({ auctionId });
      // Next player
      try {
        currentAuction = await auctionService.moveToNextPlayer({ auctionId });
        if (currentAuction.currentPlayer) {
          await channel.send({
            embeds: [
              new EmbedBuilder()
                .setColor(0xaa0000)
                .setTitle(`Next player: <@${currentAuction.currentPlayer}>`)
                .setFooter({ text: "Auction Bot" })
                .setTimestamp(new Date())
            ]
          });
        }
      } catch (e) {
        break;
      }
    }
    await channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor(0xaa0000)
          .setTitle("Auction Simulation Complete")
          .setDescription(`All players auctioned. Check status with /auction-status.`)
          .setFooter({ text: "Auction Bot" })
          .setTimestamp(new Date())
      ]
    });
    await interaction.editReply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xaa0000)
          .setTitle("Simulation Finished")
          .setDescription(`Auction simulation completed and results posted in this channel.`)
          .setFooter({ text: "Auction Bot" })
          .setTimestamp(new Date())
      ]
    });
  }
};
