import type { TestFixtures } from "e2e";

type Ui = Pick<TestFixtures, "app" | "screen" | "platform">;

export const ids = {
  home: "home.screen",
  startSession: "home.start-session",
  customize: "home.customize",
  settings: "settings.screen",
  patterns: "settings.patterns.screen",
  timerValue: "settings.timer.value",
  timerIncrease: "settings.timer.increase",
  timerDecrease: "settings.timer.decrease",
  interlude: "exercise.interlude",
  running: "exercise.running",
  paused: "exercise.paused",
  complete: "exercise.complete",
  close: "exercise.close",
  resume: "exercise.resume",
} as const;

// Every test starts from cleared app data, a fresh launch, and a 10 s wait for the home screen.
export async function openFresh({ app, screen }: Pick<Ui, "app" | "screen">): Promise<void> {
  await app.clearState();
  await app.open();
  await screen.getByTestId(ids.home).waitFor({ timeout: 10_000 });
}

// The `tapOn: home.customize` + 5 s wait for the settings screen the settings flows share.
export async function openSettings({ screen }: Pick<Ui, "screen">): Promise<void> {
  await screen.getByTestId(ids.customize).tap();
  await screen.getByTestId(ids.settings).waitFor({ timeout: 5_000 });
}

export async function closeSettings({ app, screen, platform }: Ui): Promise<void> {
  if (platform === "android") await app.back();
  else await screen.getByTestId("settings.done").tap();
  await screen.getByTestId(ids.home).waitFor({ timeout: 5_000 });
}

export async function returnFromPatterns({ app, screen, platform }: Ui): Promise<void> {
  if (platform === "android") await app.back();
  else await screen.getByRole("button", "Customizations").tap();
  await screen.getByTestId(ids.settings).waitFor({ timeout: 5_000 });
}

export async function setDisabledVoice({
  screen,
  platform,
}: Pick<Ui, "screen" | "platform">): Promise<void> {
  await screen.getByTestId("settings.voice").tap();
  if (platform === "android") {
    await screen.getByTestId("settings.voice.option.disabled").tap();
  } else {
    // "Disabled" is the last option of the wheel, so each swipe moves toward it and stops there.
    const picker = screen.getByTestId("settings.voice.picker");
    for (let i = 0; i < 3; i++) await picker.swipe({ direction: "down" });
  }
  await screen.getByText(/Disabled/).waitFor();
}

export async function setDarkTheme({
  screen,
  platform,
}: Pick<Ui, "screen" | "platform">): Promise<void> {
  if (platform === "android") {
    // agent-device refuses a node tap on the `settings.theme.option.dark` Compose
    // segmented button and on its label, because an unnamed radio covers the whole button ("no
    // parent-owned touch point outside its interactive descendants"). Tap the button's centre.
    const box = await screen.getByTestId("settings.theme.option.dark").boundingBox();
    if (!box) throw new Error("settings.theme.option.dark has no bounding box");
    await screen.tapAt({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  } else {
    await screen.getByTestId("settings.theme").tap();
    // "Dark theme" is the last option of the wheel.
    const picker = screen.getByTestId("settings.theme.picker");
    for (let i = 0; i < 2; i++) await picker.swipe({ direction: "down" });
  }
  await screen.getByText(/Dark theme/).waitFor();
}
