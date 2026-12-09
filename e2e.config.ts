import { mobile } from "@e2e-dev/mobile";
import { gateway } from "ai";
import type { E2EConfig } from "e2e";

// Install a release build first: `bun run e2e:build:ios` / `bun run e2e:build:android`.
const app = { bundleId: "com.mmazzarolo.breathly" };

export default {
  // The Vercel AI Gateway serves the model id and reads AI_GATEWAY_API_KEY.
  agents: {
    default: {
      model: gateway("openai/gpt-6-luna-fast"),
      system: "You are a thorough QA agent. Verify every outcome.",
    },
  },
  targets: [
    {
      name: "ios",
      engine: mobile({ platform: "ios", device: process.env.E2E_IOS_DEVICE }),
      app,
    },
    {
      name: "android",
      engine: mobile({ platform: "android", device: process.env.E2E_ANDROID_DEVICE }),
      app,
    },
  ],
  workers: 1,
} satisfies E2EConfig;
