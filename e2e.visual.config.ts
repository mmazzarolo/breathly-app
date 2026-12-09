import { mobile } from "@e2e-dev/mobile";
import type { E2EConfig } from "e2e";

// scripts/visual-e2e's own config, so `bun run e2e` never runs the capture. capture-installed.sh passes
// the device in E2E_IOS_DEVICE or E2E_ANDROID_DEVICE.
const app = { bundleId: "com.mmazzarolo.breathly" };

export default {
  tests: ["scripts/visual-e2e/*.e2e.ts"],
  targets: [
    { name: "ios", engine: mobile({ platform: "ios", device: process.env.E2E_IOS_DEVICE }), app },
    {
      name: "android",
      engine: mobile({ platform: "android", device: process.env.E2E_ANDROID_DEVICE }),
      app,
    },
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
