const { EmbedBuilder } = require("discord.js");
const { buildErrorEmbed } = require("../utils/embeds");
const { getLiveAuctionMessage } = require("../utils/liveMessage");
const config = require("../config");

let simUserCounter = 1;

function hasAdminRole(interaction, appConfig) {
  if (!appConfig?.adminRoleId) {
    return true;
  }

  const configuredRole = interaction.guild?.roles?.cache?.get(appConfig.adminRoleId);
  if (!configuredRole) {
    return false;
  }

  const memberHighestRole = interaction.member?.roles?.highest;
  if (!memberHighestRole) {
    return false;
  }

  return memberHighestRole.position >= configuredRole.position;
}

module.exports = {
  name: "interactionCreate",
  async execute(interaction, context) {
    try {
      if (interaction.isChatInputCommand()) {
        if (!hasAdminRole(interaction, context.appConfig)) {
          await interaction.reply({
            embeds: [buildErrorEmbed("You do not have permission to run this command.")],
            ephemeral: true
          });
          return;
        }

        const command = interaction.client.commands.get(interaction.commandName);
        if (!command) {
          return;
        }
        await command.execute(interaction, context);
        return;
      }

      if (interaction.isButton()) {
        if (interaction.customId === "next_bid_admin") {
          const isAdmin = hasAdminRole(interaction, context.appConfig);
          if (!isAdmin) {
            await interaction.reply({ embeds: [buildErrorEmbed("Only admins can use Next Bid.")], ephemeral: true });
            return;
          }

          await interaction.deferUpdate();
          const auction = await context.auctionService.getAuctionByLiveMessage({ messageId: interaction.message.id });
          await context.closeBidAndAdvance({ auctionId: auction._id, channel: interaction.channel });
        } else if (interaction.customId === "end_auction_admin") {
          const isAdmin = hasAdminRole(interaction, context.appConfig);
          if (!isAdmin) {
            await interaction.reply({ embeds: [buildErrorEmbed("Only admins can end the auction.")], ephemeral: true });
            return;
          }

          await interaction.deferUpdate();
          const auction = await context.auctionService.getAuctionByLiveMessage({ messageId: interaction.message.id });
          const { auction: endedAuction, results } = await context.auctionService.endAuction({ auctionId: auction._id });

          const message = await getLiveAuctionMessage({ channel: interaction.channel, auction: endedAuction });
          if (message) {
            await message.edit({ components: [] });
          }

          await interaction.channel.send({
            embeds: [
              new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("Auction Ended")
                .setDescription("Final results have been saved to AuctionResults.")
                .addFields(
                  { name: "Auction Id", value: `${results.auctionId}`, inline: true },
                  { name: "Sold Players", value: `${endedAuction.soldPlayers.length}`, inline: true },
                  { name: "Total Players", value: `${results.totalPlayers}`, inline: true }
                )
                .setTimestamp(new Date())
            ]
          });

          if (config.buyerRoleId) {
            for (const buyer of endedAuction.buyers) {
              if (!buyer.userId) {
                continue;
              }

              const stillBuyer = await context.auctionService.isUserBuyerInOtherAuction({
                guildId: interaction.guildId,
                userId: buyer.userId,
                excludeAuctionId: endedAuction._id
              });

              if (!stillBuyer) {
                const member = await interaction.guild.members.fetch(buyer.userId).catch(() => null);
                await member?.roles.remove(config.buyerRoleId).catch(() => null);
              }
            }
          }
        } else if (interaction.customId === "simulate_join") {
          if (!hasAdminRole(interaction, context.appConfig)) {
            await interaction.reply({
              embeds: [buildErrorEmbed("Only admins can use simulation actions.")],
              ephemeral: true
            });
            return;
          }

          const auction = await context.auctionService.getAuctionByLiveMessage({ messageId: interaction.message.id });
          // Simulate a fake player join
          const fakeUserId = `SIMUSER_${simUserCounter++}`;
          await context.auctionService.joinAuction({ auctionId: auction._id, userId: fakeUserId });
          await interaction.reply({
            embeds: [
              {
                color: 0xaa0000,
                title: "Simulated Player Joined",
                description: `Fake player **${fakeUserId}** has joined the auction pool for testing.`,
                footer: { text: "Auction Bot" },
                timestamp: new Date().toISOString()
              }
            ],
            ephemeral: true
          });
        }
        return;
      }

      if (interaction.isModalSubmit()) {
        return;
      }
    } catch (err) {
      console.error("Interaction error:", err);

      const payload = { embeds: [buildErrorEmbed(err.message || "Unexpected error")], ephemeral: true };

      if (interaction.deferred || interaction.replied) {
        await interaction.followUp(payload).catch(() => null);
      } else if (interaction.isButton() || interaction.isModalSubmit()) {
        await interaction.reply(payload).catch(() => null);
      } else {
        await interaction.reply(payload).catch(() => null);
      }
    }
  }
};
