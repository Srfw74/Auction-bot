const { EmbedBuilder } = require("discord.js");

const COLORS = {
  LIVE: 0xaa0000,
  SUCCESS: 0x2ecc71,
  ERROR: 0xaa0000,
  INFO: 0xaa0000
};

function formatBuyerLine(buyer) {
  const owner = buyer.userId ? `<@${buyer.userId}>` : "Unassigned";
  return `**${buyer.name}** | Owner: ${owner} | Budget: ${buyer.budget} | Players: ${buyer.players.length}`;
}

function formatPlayerReference(playerId) {
  if (!playerId) return "None";
  return playerId.startsWith("SIMUSER_") ? playerId : `<@${playerId}>`;
}

function buildLiveAuctionEmbed(auction) {
  const buyersPreview = auction.buyers.slice(0, 10).map(formatBuyerLine).join("\n") || "No buyers";
  const bidderText = auction.currentBidder ? `<@${auction.currentBidder}>` : "No bids yet";
  const playerText = auction.currentPlayer ? formatPlayerReference(auction.currentPlayer) : "None";

  return new EmbedBuilder()
    .setColor(COLORS.LIVE)
    .setTitle("Live Auction")
    .setDescription("Use the buttons below to place your bid in real time.")
    .addFields(
      { name: "Current Player", value: playerText, inline: true },
      { name: "Current Bid", value: `${auction.currentBid}`, inline: true },
      { name: "Highest Bidder", value: bidderText, inline: true },
      { name: "Buyers", value: buyersPreview, inline: false },
      { name: "Remaining Players", value: `${auction.playersPool.length}`, inline: true }
    )
    .setTimestamp(new Date());
}

function buildSoldEmbed(playerId, buyerUserId, teamName, price) {
  const soldTo = buyerUserId ? formatPlayerReference(buyerUserId) : "Unsold";
  const isSold = Boolean(buyerUserId);

  return new EmbedBuilder()
    .setColor(COLORS.SUCCESS)
    .setTitle(isSold ? "\uD83D\udd28 Player Sold" : "Player Unsold")
    .setDescription(isSold ? `Player sold to ${soldTo}` : "Player went unsold.")
    .addFields({
      name: "Player",
      value: formatPlayerReference(playerId),
      inline: true
    })
    .addFields(
      { name: "Buyer", value: isSold ? `${teamName} (${soldTo})` : "Unsold", inline: true },
      { name: "Final Price", value: `${price}`, inline: true }
    )
    .setTimestamp(new Date());
}

function buildRoundCompleteEmbed(auction, sold) {
  const teams = auction.buyers
    .map((buyer) => {
      const squad = buyer.players.length
        ? buyer.players.map((playerId) => formatPlayerReference(playerId)).join(", ")
        : "No players";
      const owner = buyer.userId ? formatPlayerReference(buyer.userId) : "Unassigned";
      return `**${buyer.name}**\nOwner: ${owner}\nBudget: ${buyer.budget}\nPlayers: ${squad}`;
    })
    .join("\n\n");

  const resultLine = sold.soldToBuyer
    ? `${formatPlayerReference(sold.playerId)} sold to ${formatPlayerReference(sold.soldToBuyer)} for ${sold.price}`
    : `${formatPlayerReference(sold.playerId)} went unsold`;

  return new EmbedBuilder()
    .setColor(COLORS.INFO)
    .setTitle("Bid Round Complete")
    .setDescription(resultLine)
    .addFields({ name: "Team Snapshot", value: teams || "No teams" })
    .setTimestamp(new Date());
}

function buildStatusEmbed(auction) {
  const buyersText = auction.buyers.map(formatBuyerLine).join("\n") || "No teams";
  const currentPlayer = auction.currentPlayer ? `<@${auction.currentPlayer}>` : "None";
  // Show all joined players (including simulated)
  const allPlayers = [
    ...(auction.playersPool || []),
    ...(auction.soldPlayers?.map(sp => sp.playerId) || []),
    ...(auction.currentPlayer ? [auction.currentPlayer] : [])
  ];
  // Remove duplicates
  const uniquePlayers = [...new Set(allPlayers)];
  const playersText = uniquePlayers.length
    ? uniquePlayers.map(pid => pid.startsWith('SIMUSER_') ? `Fake: ${pid}` : `<@${pid}>`).join(', ')
    : 'No players';

  return new EmbedBuilder()
    .setColor(COLORS.INFO)
    .setTitle("Auction Status")
    .setDescription("Current state of the auction.")
    .addFields(
      { name: "Auction Active", value: auction.isActive ? "Yes" : "No", inline: true },
      { name: "Current Player", value: currentPlayer, inline: true },
      { name: "Current Bid", value: `${auction.currentBid}`, inline: true },
      { name: "Players Per Team", value: `${auction.maxPlayersPerTeam || 3}`, inline: true },
      { name: "Remaining Players", value: `${auction.playersPool.length}`, inline: true },
      { name: "Unsold Queue", value: `${(auction.unsoldPlayers || []).length}`, inline: true },
      { name: "Sold Players", value: `${auction.soldPlayers.length}`, inline: true },
      { name: "Teams & Owners", value: buyersText, inline: false },
      { name: "Players", value: playersText, inline: false }
    )
    .setTimestamp(new Date());
}

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(COLORS.ERROR)
    .setTitle("Auction Error")
    .setDescription(message)
    .setFooter({ text: "Please try again or contact an admin." });
}

module.exports = {
  COLORS,
  buildLiveAuctionEmbed,
  buildSoldEmbed,
  buildRoundCompleteEmbed,
  buildStatusEmbed,
  buildErrorEmbed
};
