async function getLiveAuctionMessage({ channel, auction }) {
  if (!auction.liveMessageId) {
    return null;
  }

  try {
    const message = await channel.messages.fetch(auction.liveMessageId);
    return message;
  } catch (err) {
    return null;
  }
}

function normalizePayload(payload) {
  const nextPayload = { ...payload };
  if (!nextPayload.content || !String(nextPayload.content).trim()) {
    delete nextPayload.content;
  }
  return nextPayload;
}

async function upsertLiveAuctionMessage({ channel, auction, payload, auctionService }) {
  const existing = await getLiveAuctionMessage({ channel, auction });
  if (existing) {
    await existing.edit(normalizePayload(payload));
    return existing;
  }

  const message = await channel.send(normalizePayload(payload));
  await auctionService.setLiveMessage({
    auctionId: auction._id,
    channelId: channel.id,
    messageId: message.id
  });
  return message;
}

async function postLiveAuctionMessage({ channel, auction, payload, auctionService }) {
  const message = await channel.send(normalizePayload(payload));
  await auctionService.setLiveMessage({
    auctionId: auction._id,
    channelId: channel.id,
    messageId: message.id
  });
  return message;
}

module.exports = {
  getLiveAuctionMessage,
  upsertLiveAuctionMessage,
  postLiveAuctionMessage
};
