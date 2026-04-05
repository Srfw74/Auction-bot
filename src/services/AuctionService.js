const Auction = require("../models/Auction");
const BidHistory = require("../models/BidHistory");
const AuctionResults = require("../models/AuctionResults");

class AuctionService {
  constructor({ defaultBuyerBudget, bidCooldownMs, autoEndSeconds }) {
    this.defaultBuyerBudget = defaultBuyerBudget;
    this.bidCooldownMs = bidCooldownMs;
    this.autoEndMs = autoEndSeconds * 1000;
    this.userCooldowns = new Map();
    this.autoEndTimers = new Map();
    this.closeCycleTokens = new Map();
  }

  _assertCooldown(userId) {
    const now = Date.now();
    const last = this.userCooldowns.get(userId) || 0;
    if (now - last < this.bidCooldownMs) {
      const waitMs = this.bidCooldownMs - (now - last);
      throw new Error(`Cooldown active. Try again in ${Math.ceil(waitMs / 100) / 10}s.`);
    }
    this.userCooldowns.set(userId, now);
  }

  _getRandomPlayer(pool) {
    if (!pool.length) return null;
    const index = Math.floor(Math.random() * pool.length);
    return pool[index];
  }

  _findBuyerByUserId(auction, userId) {
    return auction.buyers.find((buyer) => buyer.userId === userId) || null;
  }

  _isBuyerUser(auction, userId) {
    return Boolean(this._findBuyerByUserId(auction, userId));
  }

  _removeFromPlayerPool(auction, userId) {
    if (auction.playersPool.includes(userId)) {
      auction.playersPool = auction.playersPool.filter((id) => id !== userId);
    }
  }

  _clearAutoEndTimer(auctionId) {
    const existing = this.autoEndTimers.get(String(auctionId));
    if (existing) {
      clearTimeout(existing);
      this.autoEndTimers.delete(String(auctionId));
    }
  }

  getCloseCycleToken(auctionId) {
    return this.closeCycleTokens.get(String(auctionId)) || 0;
  }

  invalidateCloseCycle(auctionId) {
    const nextToken = this.getCloseCycleToken(auctionId) + 1;
    this.closeCycleTokens.set(String(auctionId), nextToken);
    this._clearAutoEndTimer(auctionId);
    return nextToken;
  }

  isCloseCycleTokenCurrent(auctionId, token) {
    return this.getCloseCycleToken(auctionId) === token;
  }

  scheduleAutoEnd(auction, callback) {
    this._clearAutoEndTimer(auction._id);
    if (!auction.isActive || !auction.currentPlayer || !this.autoEndMs) {
      return;
    }

    const delayMs = auction.currentBidder ? 3000 : this.autoEndMs;
    const token = this.getCloseCycleToken(auction._id);

    const timer = setTimeout(async () => {
      this.autoEndTimers.delete(String(auction._id));
      if (!this.isCloseCycleTokenCurrent(auction._id, token)) {
        return;
      }
      try {
        await callback();
      } catch (err) {
        console.error("Auto-end callback failed:", err);
      }
    }, delayMs);

    this.autoEndTimers.set(String(auction._id), timer);
  }

  _allTeamsFilled(auction) {
    return auction.buyers.every((buyer) => buyer.players.length >= auction.maxPlayersPerTeam);
  }

  _openBuyerSlots(auction) {
    return auction.buyers.reduce(
      (count, buyer) => count + Math.max(auction.maxPlayersPerTeam - buyer.players.length, 0),
      0
    );
  }

  async createAuction({
    guildId,
    numberOfBuyers,
    baseAmount,
    buyerBudget,
    voiceChannelId = null,
    maxPlayersPerTeam = 3
  }) {
    if (numberOfBuyers < 1) {
      throw new Error("number_of_buyers must be at least 1.");
    }
    if (maxPlayersPerTeam < 1) {
      throw new Error("max_players_per_team must be at least 1.");
    }

    const buyers = Array.from({ length: numberOfBuyers }).map((_, index) => ({
      name: `T${index + 1}`,
      userId: null,
      budget: buyerBudget || this.defaultBuyerBudget,
      players: []
    }));

    return Auction.create({
      guildId,
      isActive: false,
      isJoinLocked: false,
      baseAmount,
      maxPlayersPerTeam,
      voiceChannelId,
      buyers,
      playersPool: [],
      unsoldPlayers: [],
      soldPlayers: [],
      currentPlayer: null,
      currentBid: 0,
      currentBidder: null,
      endedAt: null,
      createdAt: new Date()
    });
  }

  async getAuctionById(auctionId) {
    const auction = await Auction.findById(auctionId);
    if (!auction) {
      throw new Error("Auction not found.");
    }
    return auction;
  }

  async addPlayersToPool({ auctionId, userIds }) {
    const auction = await this.getAuctionById(auctionId);
    if (auction.isJoinLocked) {
      throw new Error("Auction join is locked.");
    }

    const uniqueIncoming = [...new Set(userIds.filter(Boolean))];
    for (const userId of uniqueIncoming) {
      if (this._isBuyerUser(auction, userId)) {
        this._removeFromPlayerPool(auction, userId);
        continue;
      }

      if (!auction.playersPool.includes(userId)) {
        auction.playersPool.push(userId);
      }
    }

    await auction.save();
    return auction;
  }

  async syncPlayerVoiceState({ auctionId, userId, channelId }) {
    const auction = await Auction.findById(auctionId);
    if (!auction || !auction.voiceChannelId || auction.isJoinLocked || auction.endedAt) {
      return null;
    }

    const shouldBeInPool = channelId === auction.voiceChannelId;
    const isInPool = auction.playersPool.includes(userId);
    const isBuyer = this._isBuyerUser(auction, userId);

    if (isBuyer) {
      if (isInPool) {
        this._removeFromPlayerPool(auction, userId);
        await auction.save();
      }
      return auction;
    }

    if (shouldBeInPool && !isInPool) {
      auction.playersPool.push(userId);
      await auction.save();
      return auction;
    }

    if (!shouldBeInPool && isInPool) {
      auction.playersPool = auction.playersPool.filter((id) => id !== userId);
      await auction.save();
      return auction;
    }

    return auction;
  }

  async syncPlayersPoolExact({ auctionId, userIds }) {
    const auction = await Auction.findById(auctionId);
    if (!auction || !auction.voiceChannelId || auction.isJoinLocked || auction.endedAt) {
      return null;
    }

    auction.playersPool = [...new Set((userIds || []).filter(Boolean))];
    auction.playersPool = auction.playersPool.filter((userId) => !this._isBuyerUser(auction, userId));
    await auction.save();
    return auction;
  }

  async updateAuctionConfig({ auctionId, voiceChannelId }) {
    const auction = await this.getAuctionById(auctionId);

    auction.voiceChannelId = voiceChannelId;
    await auction.save();
    return auction;
  }

  async getActiveAuction(auctionId) {
    const auction = await Auction.findOne({ _id: auctionId, isActive: true });
    if (!auction) {
      throw new Error("No active auction found.");
    }
    return auction;
  }

  async getActiveAuctionByChannel({ guildId, channelId }) {
    const auction = await Auction.findOne({ guildId, isActive: true, liveChannelId: channelId }).sort({ createdAt: -1 });
    if (!auction) {
      throw new Error("No active auction found in this channel.");
    }
    return auction;
  }

  async getAuctionsByGuild(guildId) {
    return Auction.find({ guildId }).sort({ createdAt: -1 });
  }

  async isUserBuyerInOtherAuction({ guildId, userId, excludeAuctionId = null }) {
    const auctions = await Auction.find({ guildId, endedAt: null });
    return auctions.some((auction) => {
      if (excludeAuctionId && String(auction._id) === String(excludeAuctionId)) {
        return false;
      }
      return auction.buyers.some((buyer) => buyer.userId === userId);
    });
  }

  async joinAuction({ auctionId, userId }) {
    const auction = await this.getAuctionById(auctionId);
    if (auction.isJoinLocked) {
      throw new Error("Auction join is locked.");
    }
    if (auction.playersPool.includes(userId)) {
      throw new Error("You are already in the auction pool.");
    }
    if (this._isBuyerUser(auction, userId)) {
      throw new Error("Buyer owners cannot join the player pool.");
    }

    auction.playersPool.push(userId);
    await auction.save();
    return auction;
  }

  async assignBuyer({ auctionId, userId, teamName }) {
    const auction = await this.getAuctionById(auctionId);

    const normalizedTeamName = String(teamName || "").trim().toLowerCase();
    const buyer = normalizedTeamName
      ? auction.buyers.find((b) => {
          const candidate = b.name.toLowerCase();
          return (
            candidate === normalizedTeamName ||
            candidate === normalizedTeamName.replace(/^team/, "t") ||
            candidate === normalizedTeamName.replace(/^t/, "team")
          );
        })
      : auction.buyers.find((b) => !b.userId);

    if (!buyer) {
      throw new Error(teamName ? `Team '${teamName}' not found.` : "No unassigned buyer teams left.");
    }

    const alreadyAssigned = auction.buyers.find((b) => b.userId === userId && b.name !== buyer.name);
    if (alreadyAssigned) {
      throw new Error("This user is already assigned to another buyer.");
    }

    buyer.userId = userId;
    this._removeFromPlayerPool(auction, userId);
    await auction.save();
    return buyer;
  }

  async removeBuyer({ auctionId, teamName }) {
    const auction = await this.getAuctionById(auctionId);

    const normalizedTeamName = String(teamName || "").trim().toLowerCase();
    const buyer = auction.buyers.find((b) => {
      const candidate = b.name.toLowerCase();
      return (
        candidate === normalizedTeamName ||
        candidate === normalizedTeamName.replace(/^team/, "t") ||
        candidate === normalizedTeamName.replace(/^t/, "team")
      );
    });

    if (!buyer) {
      throw new Error(`Team '${teamName}' not found.`);
    }

    buyer.userId = null;
    await auction.save();
    return buyer;
  }

  async _initPlayerBidHistory(auctionId, playerId, baseAmount) {
    await BidHistory.findOneAndUpdate(
      { auctionId, playerId },
      {
        $setOnInsert: {
          auctionId,
          playerId,
          bids: [
            {
              bidderId: "SYSTEM",
              amount: baseAmount,
              timestamp: new Date()
            }
          ]
        }
      },
      { upsert: true, new: true }
    );
  }

  async startAuction({ auctionId }) {
    const auction = await this.getAuctionById(auctionId);
    if (auction.isActive) {
      throw new Error("Auction is already active.");
    }
    if (!auction.playersPool.length) {
      throw new Error("No players in the pool. Use /join-auction first.");
    }

    const currentPlayer = this._getRandomPlayer(auction.playersPool);
    auction.playersPool = auction.playersPool.filter((id) => id !== currentPlayer);
    auction.currentPlayer = currentPlayer;
    auction.currentBid = auction.baseAmount;
    auction.currentBidder = null;
    auction.isJoinLocked = true;
    auction.isActive = true;
    auction.lastBidAt = new Date();

    await auction.save();
    await this._initPlayerBidHistory(auction._id, currentPlayer, auction.baseAmount);

    return auction;
  }

  async setLiveMessage({ auctionId, channelId, messageId }) {
    await Auction.updateOne(
      { _id: auctionId },
      { $set: { liveChannelId: channelId, liveMessageId: messageId } }
    );
  }

  async getAuctionByLiveMessage({ messageId }) {
    const auction = await Auction.findOne({ liveMessageId: messageId });
    if (!auction) {
      throw new Error("This message is not linked to an active auction.");
    }
    return auction;
  }

  async placeIncrementBid({ auctionId, bidderUserId, increment }) {
    this._assertCooldown(bidderUserId);

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const auction = await this.getActiveAuction(auctionId);
      if (!auction.currentPlayer) {
        throw new Error("No active player to bid on.");
      }

      const buyer = this._findBuyerByUserId(auction, bidderUserId);
      if (!buyer) {
        throw new Error("You are not assigned to a buyer team.");
      }
      if (buyer.players.length >= auction.maxPlayersPerTeam) {
        throw new Error(`Your team is full. Max players per team is ${auction.maxPlayersPerTeam}.`);
      }

      const proposedBid = auction.currentBid + increment;
      if (proposedBid > buyer.budget) {
        throw new Error("Bid exceeds your buyer budget.");
      }

      const updated = await Auction.findOneAndUpdate(
        {
          _id: auction._id,
          isActive: true,
          currentPlayer: auction.currentPlayer,
          currentBid: auction.currentBid,
          "buyers.userId": bidderUserId,
          "buyers.budget": { $gte: proposedBid }
        },
        {
          $set: {
            currentBid: proposedBid,
            currentBidder: bidderUserId,
            lastBidAt: new Date()
          }
        },
        { new: true }
      );

      if (!updated) {
        continue;
      }

      await BidHistory.findOneAndUpdate(
        { auctionId: updated._id, playerId: updated.currentPlayer },
        {
          $push: {
            bids: {
              bidderId: bidderUserId,
              amount: proposedBid,
              timestamp: new Date()
            }
          }
        },
        { new: true }
      );

      return updated;
    }

    throw new Error("Bid conflict detected. Please try again.");
  }

  async placeCustomBid({ auctionId, bidderUserId, amount }) {
    this._assertCooldown(bidderUserId);

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Custom bid must be a positive number.");
    }
    if (amount % 10 !== 0) {
      throw new Error("Custom bid must be a multiple of 10.");
    }

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const auction = await this.getActiveAuction(auctionId);
      if (!auction.currentPlayer) {
        throw new Error("No active player to bid on.");
      }

      const buyer = this._findBuyerByUserId(auction, bidderUserId);
      if (!buyer) {
        throw new Error("You are not assigned to a buyer team.");
      }
      if (buyer.players.length >= auction.maxPlayersPerTeam) {
        throw new Error(`Your team is full. Max players per team is ${auction.maxPlayersPerTeam}.`);
      }
      if (amount <= auction.currentBid) {
        throw new Error("Bid must be greater than current bid.");
      }
      if (amount > buyer.budget) {
        throw new Error("Bid exceeds your buyer budget.");
      }

      const updated = await Auction.findOneAndUpdate(
        {
          _id: auction._id,
          isActive: true,
          currentPlayer: auction.currentPlayer,
          currentBid: auction.currentBid,
          "buyers.userId": bidderUserId,
          "buyers.budget": { $gte: amount }
        },
        {
          $set: {
            currentBid: amount,
            currentBidder: bidderUserId,
            lastBidAt: new Date()
          }
        },
        { new: true }
      );

      if (!updated) {
        continue;
      }

      await BidHistory.findOneAndUpdate(
        { auctionId: updated._id, playerId: updated.currentPlayer },
        {
          $push: {
            bids: {
              bidderId: bidderUserId,
              amount,
              timestamp: new Date()
            }
          }
        },
        { new: true }
      );

      return updated;
    }

    throw new Error("Bid conflict detected. Please submit again.");
  }

  async endCurrentBid({ auctionId }) {
    const auction = await this.getActiveAuction(auctionId);
    if (!auction.currentPlayer) {
      throw new Error("No current player to end bidding for.");
    }

    this._clearAutoEndTimer(auction._id);

    const playerId = auction.currentPlayer;
    const soldPrice = auction.currentBid;
    const winningUserId = auction.currentBidder;

    let winningBuyer = null;
    if (winningUserId) {
      winningBuyer = auction.buyers.find((b) => b.userId === winningUserId) || null;
      if (!winningBuyer) {
        throw new Error("Winning bidder is no longer assigned to a buyer.");
      }
      if (winningBuyer.players.length >= auction.maxPlayersPerTeam) {
        throw new Error(`Winning buyer team is full. Max players per team is ${auction.maxPlayersPerTeam}.`);
      }
      if (soldPrice > winningBuyer.budget) {
        throw new Error("Winning buyer budget is insufficient.");
      }

      winningBuyer.budget -= soldPrice;
      winningBuyer.players.push(playerId);
    }

    auction.soldPlayers.push({
      playerId,
      soldToBuyer: winningUserId,
      price: winningUserId ? soldPrice : 0
    });

    if (!winningUserId) {
      auction.unsoldPlayers.push(playerId);
    }

    auction.currentPlayer = null;
    auction.currentBid = 0;
    auction.currentBidder = null;
    await auction.save();

    return {
      auction,
      sold: {
        playerId,
        soldToBuyer: winningUserId,
        teamName: winningBuyer ? winningBuyer.name : "Unsold",
        price: winningUserId ? soldPrice : 0
      }
    };
  }

  async moveToNextPlayer({ auctionId }) {
    const auction = await this.getActiveAuction(auctionId);
    if (auction.currentPlayer) {
      throw new Error("Current player is still active. Use /end-bid first.");
    }
    if (!auction.playersPool.length) {
      if (auction.unsoldPlayers.length && !this._allTeamsFilled(auction)) {
        auction.playersPool = [...auction.unsoldPlayers];
        auction.unsoldPlayers = [];
        await auction.save();
      }
    }
    if (!auction.playersPool.length) {
      throw new Error("No players left. End auction with /auction-end.");
    }

    const nextPlayer = this._getRandomPlayer(auction.playersPool);
    auction.playersPool = auction.playersPool.filter((id) => id !== nextPlayer);
    auction.currentPlayer = nextPlayer;
    auction.currentBid = auction.baseAmount;
    auction.currentBidder = null;
    auction.lastBidAt = new Date();
    await auction.save();

    await this._initPlayerBidHistory(auction._id, nextPlayer, auction.baseAmount);

    return auction;
  }

  async endAuction({ auctionId }) {
    const auction = await this.getActiveAuction(auctionId);

    this._clearAutoEndTimer(auction._id);

    auction.isActive = false;
    auction.isJoinLocked = true;
    auction.endedAt = new Date();
    await auction.save();

    const totalPlayers = auction.soldPlayers.length + auction.playersPool.length + auction.unsoldPlayers.length + (auction.currentPlayer ? 1 : 0);

    const results = await AuctionResults.findOneAndUpdate(
      { auctionId: auction._id },
      {
        auctionId: auction._id,
        buyers: auction.buyers,
        soldPlayers: auction.soldPlayers,
        totalPlayers,
        completedAt: new Date()
      },
      { upsert: true, new: true }
    );

    return { auction, results };
  }
}

module.exports = AuctionService;
