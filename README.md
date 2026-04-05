# Discord IPL Auction Bot

Production-grade Discord auction bot with real-time bidding using buttons/modals, persistent MongoDB storage, and a clean service-driven architecture.

## Tech

- Node.js
- discord.js v14
- MongoDB + Mongoose
- dotenv

## Project Structure

- `src/commands` Slash command handlers (no DB logic)
- `src/events` Discord event handlers
- `src/models` Mongoose schemas
- `src/services` Core auction logic (`AuctionService`)
- `src/utils` Embeds, components, and live-message helpers

## Features

- Real-time bidding via buttons: `+100`, `+500`, `+1000`, `Custom Bid`
- Custom bid via modal input
- Single live message updated using `message.edit()`
- Persistent bid history (`BidHistory`)
- Auction snapshots at completion (`AuctionResults`)
- Per-user anti-spam cooldown for bids
- Concurrency-safe bid updates with conditional atomic writes
- Optional auto-end timer when bidding is idle

## Commands

- `/auction-create number_of_buyers base_amount [buyer_budget]`
- `/join-auction`
- `/assign-buyer user team`
- `/auction-start`
- `/end-bid`
- `/next-player`
- `/auction-status`
- `/auction-end`

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy environment template and fill values:

```bash
copy .env.example .env
```

3. Configure `.env`:

- `DISCORD_TOKEN`: Bot token
- `DISCORD_CLIENT_ID`: Discord application client ID
- `DISCORD_GUILD_ID`: Test guild ID (optional, but recommended for fast command updates)
- `MONGODB_URI`: MongoDB connection string
- `DEFAULT_BUYER_BUDGET`: Fallback buyer budget
- `BID_COOLDOWN_MS`: Anti-spam cooldown (default `1500`)
- `AUTO_END_SECONDS`: Idle timeout before auto ending a bid

4. Register slash commands:

```bash
npm run deploy-commands
```

5. Start bot:

```bash
npm run start
```

## MongoDB Models

### Auction

- `isActive`, `baseAmount`, `buyers[]`, `playersPool[]`, `soldPlayers[]`
- `currentPlayer`, `currentBid`, `currentBidder`, `createdAt`
- additional operational fields: `guildId`, `isJoinLocked`, `liveChannelId`, `liveMessageId`, `lastBidAt`

### BidHistory

- `auctionId`, `playerId`, `bids[]`
- stores every bid step-by-step with timestamp

### AuctionResults

- `auctionId`, `buyers`, `soldPlayers`, `totalPlayers`, `completedAt`

## Notes

- Only assigned buyer users can bid.
- Bids are validated against current highest bid and buyer budget.
- Commands are thin; all business rules live in `AuctionService`.
- Keep bot permissions enabled for sending messages, embedding links, and managing messages in auction channels.
