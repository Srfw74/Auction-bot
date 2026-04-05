const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { Client, GatewayIntentBits, Collection } = require("discord.js");
const config = require("./config");
const AuctionService = require("./services/AuctionService");
const { buildLiveAuctionEmbed, buildSoldEmbed, buildRoundCompleteEmbed } = require("./utils/embeds");
const { getLiveAuctionMessage, upsertLiveAuctionMessage, postLiveAuctionMessage } = require("./utils/liveMessage");

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildBuyerPingText(auction) {
  const mentions = [...new Set(auction.buyers.map((buyer) => buyer.userId).filter(Boolean))]
    .map((userId) => `<@${userId}>`)
    .join(" ");
  return mentions || null;
}

function buildSimpleStatusEmbed(title, description) {
  const embed = new (require("discord.js").EmbedBuilder)()
    .setColor(0xaa0000)
    .setTitle(title)
    .setTimestamp(new Date());

  if (description) {
    embed.setDescription(description);
  }

  return embed;
}

function snapshotAuctionState(auction) {
  return {
    currentPlayer: auction.currentPlayer || null,
    currentBid: auction.currentBid || 0,
    currentBidder: auction.currentBidder || null,
    lastBidAtMs: auction.lastBidAt ? new Date(auction.lastBidAt).getTime() : 0
  };
}

function hasAuctionStateChanged(snapshot, latestAuction) {
  if (!latestAuction || !latestAuction.isActive) {
    return true;
  }

  const latestLastBidAtMs = latestAuction.lastBidAt ? new Date(latestAuction.lastBidAt).getTime() : 0;
  return (
    (latestAuction.currentPlayer || null) !== snapshot.currentPlayer ||
    (latestAuction.currentBid || 0) !== snapshot.currentBid ||
    (latestAuction.currentBidder || null) !== snapshot.currentBidder ||
    latestLastBidAtMs !== snapshot.lastBidAtMs
  );
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});
client.commands = new Collection();

const auctionService = new AuctionService({
  defaultBuyerBudget: config.defaultBuyerBudget,
  bidCooldownMs: config.bidCooldownMs,
  autoEndSeconds: config.autoEndSeconds
});

async function refreshLiveAuction({ auctionId, channel, autoEnd = false }) {
  return closeBidAndAdvance({ auctionId, channel, autoEnd });
}

async function closeBidAndAdvance({ auctionId, channel, autoEnd = false }) {
  const liveAuction = await auctionService.getActiveAuction(auctionId);
  const initialSnapshot = snapshotAuctionState(liveAuction);
  const closeToken = auctionService.getCloseCycleToken(auctionId);
  console.log(
    `[CloseCycle] Start auction=${auctionId} player=${initialSnapshot.currentPlayer} bid=${initialSnapshot.currentBid}`
  );

  await channel.send({
    embeds: [buildSimpleStatusEmbed("Going Once...")]
  });
  await wait(3000);

  if (!auctionService.isCloseCycleTokenCurrent(auctionId, closeToken)) {
    console.log(`[CloseCycle] Abort at Going Once auction=${auctionId} due to newer bid cycle`);
    return { aborted: true, reason: "New bid arrived during Going Once." };
  }

  let latestAuction = await auctionService.getActiveAuction(auctionId).catch(() => null);
  if (hasAuctionStateChanged(initialSnapshot, latestAuction)) {
    console.log(`[CloseCycle] Abort at Going Once auction=${auctionId} due to new bid/state change`);
    return { aborted: true, reason: "Bid updated during Going Once." };
  }

  await channel.send({
    embeds: [buildSimpleStatusEmbed("Going Twice...")]
  });
  await wait(3000);

  if (!auctionService.isCloseCycleTokenCurrent(auctionId, closeToken)) {
    console.log(`[CloseCycle] Abort at Going Twice auction=${auctionId} due to newer bid cycle`);
    return { aborted: true, reason: "New bid arrived during Going Twice." };
  }

  latestAuction = await auctionService.getActiveAuction(auctionId).catch(() => null);
  if (hasAuctionStateChanged(initialSnapshot, latestAuction)) {
    console.log(`[CloseCycle] Abort at Going Twice auction=${auctionId} due to new bid/state change`);
    return { aborted: true, reason: "Bid updated during Going Twice." };
  }

  const { auction, sold } = await auctionService.endCurrentBid({ auctionId });

  const message = await getLiveAuctionMessage({ channel, auction });
  if (message) {
    await message.edit({ components: [] });
  }

  await channel.send({ embeds: [buildSoldEmbed(sold.playerId, sold.soldToBuyer, sold.teamName, sold.price)] });

  await channel.send({ embeds: [buildRoundCompleteEmbed(auction, sold)] });

  let nextAuction = null;
  try {
    nextAuction = await auctionService.moveToNextPlayer({ auctionId });
  } catch (err) {
    if (!String(err.message).includes("No players left")) {
      throw err;
    }
  }

  if (nextAuction) {
    await postLiveAuctionMessage({
      channel,
      auction: nextAuction,
      payload: {
        content: buildBuyerPingText(nextAuction),
        embeds: [buildLiveAuctionEmbed(nextAuction)]
      },
      auctionService
    });

    auctionService.scheduleAutoEnd(nextAuction, async () => {
      await refreshLiveAuction({ auctionId, channel, autoEnd: true });
    });
  } else if (autoEnd) {
    await channel.send({
      embeds: [
        buildLiveAuctionEmbed(auction)
          .setTitle("Auction Queue Empty")
          .setDescription("No players are left in the pool. Use /auction-end to finalize.")
      ]
    });
  }

  return { auction, sold, nextAuction };
}

function loadCommands() {
  const commandsPath = path.join(__dirname, "commands");
  const files = fs.readdirSync(commandsPath).filter((file) => file.endsWith(".js"));

  for (const file of files) {
    const command = require(path.join(commandsPath, file));
    client.commands.set(command.data.name, command);
  }
}

function loadEvents(context) {
  const eventsPath = path.join(__dirname, "events");
  const files = fs.readdirSync(eventsPath).filter((file) => file.endsWith(".js"));

  for (const file of files) {
    const event = require(path.join(eventsPath, file));
    if (event.once) {
      client.once(event.name, (...args) => event.execute(...args, context));
    } else {
      client.on(event.name, (...args) => event.execute(...args, context));
    }
  }
}

async function start() {
  await mongoose.connect(config.mongodbUri);
  console.log("Connected to MongoDB");

  loadCommands();
  loadEvents({
    appConfig: config,
    auctionService,
    refreshLiveAuction,
    closeBidAndAdvance,
    updateLiveEmbed: async (auction, channel) => {
      await upsertLiveAuctionMessage({
        channel,
        auction,
        payload: {
          content: buildBuyerPingText(auction),
          embeds: [buildLiveAuctionEmbed(auction)]
        },
        auctionService
      });
    }
  });

  await client.login(config.discordToken);
}

start().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
