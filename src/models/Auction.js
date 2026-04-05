const mongoose = require("mongoose");

const BuyerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    userId: { type: String, default: null },
    budget: { type: Number, required: true, min: 0 },
    players: [{ type: String }]
  },
  { _id: false }
);

const SoldPlayerSchema = new mongoose.Schema(
  {
    playerId: { type: String, required: true },
    soldToBuyer: { type: String, default: null },
    price: { type: Number, default: 0 }
  },
  { _id: false }
);

const AuctionSchema = new mongoose.Schema({
  guildId: { type: String, required: true, index: true },
  isActive: { type: Boolean, default: false },
  isJoinLocked: { type: Boolean, default: false },
  baseAmount: { type: Number, required: true, min: 1 },
  maxPlayersPerTeam: { type: Number, required: true, min: 1, default: 3 },
  buyers: [BuyerSchema],
  playersPool: [{ type: String }],
  unsoldPlayers: [{ type: String }],
  soldPlayers: [SoldPlayerSchema],
  currentPlayer: { type: String, default: null },
  currentBid: { type: Number, default: 0 },
  currentBidder: { type: String, default: null },
  voiceChannelId: { type: String, default: null },
  liveChannelId: { type: String, default: null },
  liveMessageId: { type: String, default: null },
  lastBidAt: { type: Date, default: null },
  endedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Auction", AuctionSchema);
