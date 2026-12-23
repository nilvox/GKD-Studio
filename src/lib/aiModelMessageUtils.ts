/** Split from aiModelPrompts.ts — behavior preserved; public API is re-exported by ./aiModelPrompts. */
import { AiChatMessage, AiChatMessageContent } from "./aiModelTypes";

export function aiMessageTextContent(content: AiChatMessageContent): string {
  if (typeof content === "string") return content;
  return content
    .filter((part) => part.type === "text")
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("\n");
}

export function stripAiMessageImages(messages: AiChatMessage[]): AiChatMessage[] {
  return messages.map((message) => ({
    ...message,
    content: aiMessageTextContent(message.content),
  }));
}

export function aiMessagesHaveImage(messages: AiChatMessage[]): boolean {
  return messages.some((message) => hasImageContent(message.content));
}

export function shouldRetryTextOnlyAfterMultimodalError(cause: unknown): boolean {
  const message = cause instanceof Error ? cause.message : String(cause);
  return /(^|\D)(400|404|415|422)(\D|$)|image_url|image|vision|multimodal|unsupported|not\s+support/i.test(
    message,
  );
}

export function buildUserContent(
  text: string,
  imageUrl: string | undefined,
): AiChatMessageContent {
  const trimmedImageUrl = imageUrl?.trim();
  if (!trimmedImageUrl) return text;
  return [
    {
      type: "text",
      text,
    },
    {
      type: "image_url",
      image_url: {
        url: trimmedImageUrl,
      },
    },
  ];
}

export function hasImageContent(content: AiChatMessageContent): boolean {
  return (
    Array.isArray(content) &&
    content.some((part) => part.type === "image_url" && Boolean(part.image_url.url))
  );
}
