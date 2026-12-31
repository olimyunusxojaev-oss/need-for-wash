// В демо нет ключа API: отвечает простой помощник из server/ai.js
export default class Anthropic { static RateLimitError = class extends Error {}; static APIError = class extends Error {}; static AnthropicError = class extends Error {}; }
export const betaTool = x => x;
