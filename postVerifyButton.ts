// One-time script: posts the message with the "Verify" button in your verification channel.
// Run it once (or again if you delete the message):
//   deno run --allow-net --allow-env --allow-read postVerifyButton.ts <verification-channel-id>
// Clicks on the button are then handled by handler.ts on your deployed bot.
import { BOT_TOKEN, DISCORD_API_ENDPOINT } from "./env.ts";
import { VERIFY_BUTTON_ID } from "./ids.ts";

const channelId = Deno.args[0];
if (!channelId) {
  console.error(
    "Usage: deno run --allow-net --allow-env --allow-read postVerifyButton.ts <channel-id>",
  );
  Deno.exit(1);
}
if (!BOT_TOKEN) {
  console.error("BOT_TOKEN is not set (in .env or the environment).");
  Deno.exit(1);
}

const response = await fetch(
  `${DISCORD_API_ENDPOINT}/channels/${channelId}/messages`,
  {
    method: "POST",
    headers: {
      "Authorization": `Bot ${BOT_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      content:
        "**Welcome!** To get access to the server, click **Verify** below and enter the email you used in the form.",
      components: [
        {
          type: 1, // Action Row
          components: [
            {
              type: 2, // Button
              style: 3, // green
              label: "Verify",
              emoji: { name: "✅" },
              custom_id: VERIFY_BUTTON_ID,
            },
          ],
        },
      ],
    }),
  },
);

if (!response.ok) {
  console.error(`Failed to post: ${response.status}`, await response.text());
  Deno.exit(1);
}
const message = await response.json();
console.log(
  `Posted verify message ${message.id} in channel ${channelId}. Pin it if you like.`,
);
