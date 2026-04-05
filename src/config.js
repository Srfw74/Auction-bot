const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function loadJsonConfig() {
  const configPath = path.resolve(process.cwd(), "config.json");
  if (!fs.existsSync(configPath)) {
    return {};
  }

  try {
    return JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch (error) {
    throw new Error(`Invalid config.json: ${error.message}`);
  }
}

const fileConfig = loadJsonConfig();

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

module.exports = {
  discordToken: required("DISCORD_TOKEN"),
  clientId: required("DISCORD_CLIENT_ID"),
  guildId: process.env.DISCORD_GUILD_ID || null,
  mongodbUri: required("MONGODB_URI"),
  defaultBuyerBudget: Number(process.env.DEFAULT_BUYER_BUDGET || 10000),
  bidCooldownMs: Number(process.env.BID_COOLDOWN_MS || 1500),
  autoEndSeconds: Number(process.env.AUTO_END_SECONDS || 30),
  adminRoleId: process.env.ADMIN_ROLE_ID || fileConfig.adminRoleId || null,
  buyerRoleId: process.env.BUYER_ROLE_ID || fileConfig.buyerRoleId || "1489702281916973057"
};
