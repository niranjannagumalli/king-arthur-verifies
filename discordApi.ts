import { BOT_TOKEN, DISCORD_API_ENDPOINT } from "./env.ts";

// Function to assign a role to a user in a Discord guild.
export async function assignRole(
  guildId: string,
  userId: string,
  roleId: string,
) {
  if (!BOT_TOKEN) {
    throw new Error("BOT_TOKEN is not defined in the environment.");
  }

  const url =
    `${DISCORD_API_ENDPOINT}/guilds/${guildId}/members/${userId}/roles/${roleId}`;

  const response = await fetch(url, {
    method: "PUT",
    headers: {
      "Authorization": `Bot ${BOT_TOKEN}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const errorData = await response.json(); // Attempt to get more detailed error
    throw new Error(
      `Failed to assign role: ${response.status} - ${
        JSON.stringify(errorData)
      }`,
    );
  }
  // A successful role assignment typically returns a 204 No Content, so we don't need to parse JSON.
}

export async function sendIntroMessage(
  channelId: string,
  bio: string,
  linkedin: string | null,
  userId: string,
) {
  if (!BOT_TOKEN) {
    throw new Error("BOT_TOKEN is not defined in the environment.");
  }

  const url = `${DISCORD_API_ENDPOINT}/channels/${channelId}/messages`;

  const responseContentBeginning =
    `.\n.\n.\nWelcome <@${userId}>👋\nHere's what they have to say about themselves\n\n${bio}\n\n`;
  const linkedinSection = `You can find them on LinkedIn at:\n${linkedin}\n`;
  const theEnd = ".\n.\n.\n";
  const responseContent = responseContentBeginning +
    (linkedin ? `${linkedinSection}` : "") + theEnd;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bot ${BOT_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      content: responseContent,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    console.error("Failed to send intro message:", errorData);
    throw new Error(
      `Failed to send intro message: ${response.status} - ${
        JSON.stringify(errorData)
      }`,
    );
  }
}

// Replaces the "thinking..." message of a deferred interaction reply with the final text.
// Uses the interaction token, so no bot token is needed.
export async function editOriginalResponse(
  applicationId: string,
  interactionToken: string,
  content: string,
) {
  const url =
    `${DISCORD_API_ENDPOINT}/webhooks/${applicationId}/${interactionToken}/messages/@original`;
  const response = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }), // show mentions, ping nobody
  });
  if (!response.ok) {
    throw new Error(
      `Failed to edit interaction response: ${response.status} - ${await response
        .text()}`,
    );
  }
}
