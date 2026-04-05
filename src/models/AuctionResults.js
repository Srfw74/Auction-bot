const mongoose = require("mongoose");

const AuctionResultsSchema = new mongoose.Schema({
  auctionId: { type: mongoose.Schema.Types.ObjectId, ref: "Auction", required: true, unique: true },
  buyers: { type: Array, required: true },
  soldPlayers: { type: Array, required: true },
  totalPlayers: { type: Number, required: true },
  completedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("AuctionResults", AuctionResultsSchema);
