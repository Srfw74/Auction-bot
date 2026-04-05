const mongoose = require("mongoose");

const BidEntrySchema = new mongoose.Schema(
  {
    bidderId: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
    timestamp: { type: Date, default: Date.now }
  },
  { _id: false }
);

const BidHistorySchema = new mongoose.Schema({
  auctionId: { type: mongoose.Schema.Types.ObjectId, ref: "Auction", required: true, index: true },
  playerId: { type: String, required: true, index: true },
  bids: [BidEntrySchema]
});

BidHistorySchema.index({ auctionId: 1, playerId: 1 }, { unique: true });

module.exports = mongoose.model("BidHistory", BidHistorySchema);
