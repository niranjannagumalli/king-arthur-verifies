import { verifySignature } from "./signature.ts";
import { findApplicant } from "./sheet.ts";
import {
  assignRole,
  editOriginalResponse,
  sendIntroMessage,
} from "./discordApi.ts";
import {
  ADMIN_USER_ID,
  DISCORD_ROLE_ID,
  INTRODUCTION_CHANNEL_ID,
} from "./env.ts";
import { EMAIL_INPUT_ID, VERIFY_BUTTON_ID, VERIFY_MODAL_ID } from "./ids.ts";

// Discord interaction types we handle
const PING = 1;
const APPLICATION_COMMAND = 2; // the /email slash command
const MESSAGE_COMPONENT = 3; // the Verify button being clicked
const MODAL_SUBMIT = 5; // the email popup being submitted

// The home function handles incoming requests to the server. It verifies the request signature, checks the request type, and processes the verification status of a user based on their email.
// The same verification runs whether the user used the /email slash command or the Verify button + popup.
export async function home(request: Request) {
  if (request.method !== "POST") {
    return Response.json(
      { error: "Method Not Allowed" },
      { status: 405 },
    );
  }
  // these are the headers which are included in a request sent by discord.
  if (
    !request.headers.has("X-Signature-Ed25519") ||
    !request.headers.has("X-Signature-Timestamp")
  ) {
    return Response.json(
      { error: "Missing required headers" },
      { status: 400 },
    );
  }
  const { valid, body } = await verifySignature(request);
  if (!valid) {
    return Response.json(
      { error: "Invalid request" },
      {
        status: 401,
      },
    );
  }

  const {
    type = 0,
    data = { options: [] },
    guild_id,
    member = { user: {} },
    application_id,
    token,
  } = JSON.parse(body);
  // Discord performs Ping interactions to test our application.
  if (type === PING) {
    return Response.json({
      type: 1,
    });
  }

  // /email <address>
  if (type === APPLICATION_COMMAND) {
    const { value } = data.options.find((option: { name: string }) =>
      option.name === "email"
    );
    return deferredVerify(
      value,
      guild_id,
      member.user.id,
      application_id,
      token,
    );
  }

  // Verify button clicked -> open the email popup (modal).
  if (type === MESSAGE_COMPONENT && data.custom_id === VERIFY_BUTTON_ID) {
    return Response.json({
      type: 9, // MODAL
      data: {
        custom_id: VERIFY_MODAL_ID,
        title: "Verify your membership",
        components: [
          {
            type: 18, // Label
            label: "Email address",
            description: "The email you used when filling in the form",
            component: {
              type: 4, // Text Input
              custom_id: EMAIL_INPUT_ID,
              style: 1, // single line
              placeholder: "you@example.com",
              min_length: 3,
              max_length: 320,
              required: true,
            },
          },
        ],
      },
    });
  }

  // Popup submitted -> verify the email exactly like /email does.
  if (type === MODAL_SUBMIT && data.custom_id === VERIFY_MODAL_ID) {
    const email = findInputValue(data.components, EMAIL_INPUT_ID);
    if (!email) {
      return ephemeralReply("Please enter your email address and try again.");
    }
    return deferredVerify(
      email,
      guild_id,
      member.user.id,
      application_id,
      token,
    );
  }

  return Response.json({ error: "bad request" }, { status: 400 });
}

// "please contact @you" when ADMIN_USER_ID is set, otherwise "please contact an admin".
function contactAdmin() {
  return ADMIN_USER_ID
    ? `please contact <@${ADMIN_USER_ID}>`
    : "please contact an admin";
}

// Looks up the email in the sheet, assigns the role, marks the sheet and posts the intro.
// Returns the message to show (only) to the user.
async function verifyEmail(
  email: string,
  guildId: string,
  userId: string,
): Promise<string> {
  const applicant = await findApplicant(email.trim());

  if (!applicant) {
    return "Hello, We did not find your email in the database. Could you please retry with your correct email id which you have filled in the form? " +
      `If you're sure it's correct, ${contactAdmin()}.`;
  }
  if (applicant.alreadyVerified) {
    return `Looks like you're already verified. If you still don't have access, ${contactAdmin()}.`;
  }

  if (!DISCORD_ROLE_ID) {
    console.error("DISCORD_ROLE_ID is not defined in the environment.");
    return `We found your email, but I couldn't assign your role due to a configuration error. Sorry! ${
      capitalize(contactAdmin())
    }.`;
  }

  // 1. Role first: if this fails, nothing else has changed and the user can retry.
  try {
    await assignRole(guildId, userId, DISCORD_ROLE_ID);
  } catch (error) {
    console.error("Error assigning role:", error);
    return `We found your email, but I couldn't assign your role. ${
      capitalize(contactAdmin())
    }.`;
  }

  // 2. Only now mark the sheet. The user already has access, so a failure here is only logged.
  try {
    await applicant.markVerified();
  } catch (error) {
    console.error(
      `Role assigned but could not mark ${userId} as verified in the sheet:`,
      error,
    );
  }

  // 3. Intro. A failure here doesn't affect access, so the user still gets the success message.
  let content =
    "Hello, You've been successfully verified and assigned the verified role!";
  try {
    await sendIntroMessage(
      INTRODUCTION_CHANNEL_ID,
      applicant.bio,
      applicant.linkedin,
      userId,
    );
  } catch (error) {
    console.error("Error posting intro message:", error);
    content +=
      `\n(I couldn't post your introduction, but your access is all set. If you'd like it posted, ${contactAdmin()}.)`;
  }
  return content;
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// The sheet lookup can take longer than the 3 seconds Discord waits for a reply.
// So we reply right away with "thinking..." (a deferred reply) and edit that
// message with the result once verification finishes (Discord allows 15 minutes).
function deferredVerify(
  email: string,
  guildId: string,
  userId: string,
  applicationId: string,
  interactionToken: string,
) {
  verifyEmail(email, guildId, userId)
    .catch((error) => {
      console.error("Verification failed:", error);
      return `Sorry, something went wrong while verifying you. Please try again in a minute. If it keeps failing, ${contactAdmin()}.`;
    })
    .then((content) =>
      editOriginalResponse(applicationId, interactionToken, content)
    )
    .catch((error) =>
      console.error("Could not send verification result:", error)
    );

  return Response.json({
    type: 5, // DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE: shows "<bot> is thinking..."
    data: { flags: 64 }, // only the user sees it
  });
}

function ephemeralReply(content: string) {
  return Response.json({
    type: 4,
    data: {
      content,
      flags: 64, // only the user who clicked/typed sees it
    },
  });
}

// Finds a text input's value in a modal submission. Walks the tree so it works
// with both the Label layout ({component}) and the older action-row layout ({components}).
// deno-lint-ignore no-explicit-any
function findInputValue(
  components: any[] = [],
  customId: string,
): string | undefined {
  for (const c of components) {
    if (c.custom_id === customId && typeof c.value === "string") return c.value;
    const nested = c.component ? [c.component] : c.components;
    const found = nested && findInputValue(nested, customId);
    if (found) return found;
  }
  return undefined;
}
