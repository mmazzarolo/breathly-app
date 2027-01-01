import { useIsFocused } from "@react-navigation/native";
import { Asset } from "expo-asset";
import React, { useEffect, useMemo, useRef } from "react";
import { patternPresets } from "@breathly/assets/pattern-presets";
import { SettingsRecovery } from "@breathly/common/settings-recovery";
import type { RootStackParamList } from "@breathly/core/navigator";
import { useRibbonDrift, type Drift } from "@breathly/design/ribbon-drift";
import { ribbonPath, webRibbonColors } from "@breathly/design/ribbon-geometry";
import { sessionColors } from "@breathly/design/session-colors";
import { useColorScheme } from "@breathly/design/theme";
import { unlockSound } from "@breathly/services/audio.web";
import { useSettingsStore } from "@breathly/stores/settings";
import {
  maximumTimeLimitMs,
  selectedPattern,
  timeLimitStepMs,
} from "@breathly/stores/settings-state";
import { useStorageStatus } from "@breathly/stores/settings-storage";
import { guidedBreathingModes, guideLabels } from "@breathly/types/guided-breathing-mode";
import type { PatternSteps } from "@breathly/types/pattern-preset";
import { guidePlan } from "../exercise-screen/guide-plan";
import { plannedDuration } from "../exercise-screen/session-time";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import "./home.css";

const mark = Asset.fromModule(require("../../../assets/favicon.png")).uri;
const limits = Array.from(
  { length: 1 + maximumTimeLimitMs / timeLimitStepMs },
  (_, i) => i * timeLimitStepMs,
);
const captions = ["In", "Hold", "Out", "Hold"];

function Strand({ steps, drift }: { steps: PatternSteps; drift: Drift }) {
  const element = useRef<SVGSVGElement>(null);
  const path = useMemo(() => ribbonPath(steps, 1, 1.28), [steps]);
  useEffect(() => {
    const svg = element.current;
    if (!svg?.animate || !drift.duration) return;
    const frames: Keyframe[] = [];
    for (let i = 0; i < drift.frames.length; i += 5) {
      const [b, c, d, x, y] = drift.frames.slice(i, i + 5);
      frames.push({
        transform:
          "translate(" +
          x! * 100 +
          "%, " +
          y! * 100 +
          "%) matrix(1," +
          b +
          "," +
          c +
          "," +
          d +
          ",0,0)",
      });
    }
    const movement = svg.animate(frames, { duration: drift.duration, iterations: Infinity });
    movement.currentTime = (Date.now() - drift.start) % drift.duration;
    return () => movement.cancel();
  }, [drift]);
  return (
    <div className="strand" aria-hidden="true">
      <svg ref={element} viewBox="0 0 400 400" preserveAspectRatio="none">
        <defs>
          <linearGradient id="tide" x1="0%" y1="68%" x2="100%" y2="30%">
            {webRibbonColors.map((color, i) => (
              <stop key={color} offset={i / 4} stopColor={color} />
            ))}
          </linearGradient>
        </defs>
        <path
          d={path}
          fill="none"
          stroke="url(#tide)"
          vectorEffect="non-scaling-stroke"
          strokeWidth="1.1"
          strokeOpacity=".78"
        />
      </svg>
    </div>
  );
}

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="m3 6 5 5 5-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HomeScreen({ navigation }: NativeStackScreenProps<RootStackParamList, "Home">) {
  const focused = useIsFocused();
  const { drift, snapshot } = useRibbonDrift(focused);
  const theme = useColorScheme();
  const settings = useSettingsStore();
  const { name, steps } = selectedPattern(settings);
  const issue = useStorageStatus((s) => s.issue);
  const blocked = issue === "damaged" || issue === "unreadable";
  const { timeLimit, guidedBreathingVoice: voice, selectPattern } = settings;
  const estimate = plannedDuration(guidePlan(steps, timeLimit));
  // The landing page can set an explicit theme before the app is opened.
  // Keep the two pages in sync without saving a system theme as a preference.
  useEffect(() => {
    if (blocked) return;
    const key = "breathly-theme";
    try {
      const choice = localStorage.getItem(key);
      const current = useSettingsStore.getState();
      if (
        (choice === "dark" || choice === "light") &&
        (current.shouldFollowSystemDarkMode || current.theme !== choice)
      ) {
        current.setTheme(choice);
      }
    } catch {}
    return useSettingsStore.subscribe((next, prev) => {
      if (
        next.theme === prev.theme &&
        next.shouldFollowSystemDarkMode === prev.shouldFollowSystemDarkMode
      )
        return;
      try {
        if (next.shouldFollowSystemDarkMode) localStorage.removeItem(key);
        else localStorage.setItem(key, next.theme);
      } catch {}
    });
  }, [blocked]);
  useEffect(() => {
    const url = new URL(location.href);
    const id = url.searchParams.get("pattern");
    if (!id || blocked) return;
    if (patternPresets.some((p) => p.id === id)) selectPattern(id);
    // Consume this selection once so a refresh keeps later edits.
    url.searchParams.delete("pattern");
    history.replaceState(history.state, "", url);
  }, [selectPattern, blocked]);
  useEffect(() => {
    document.documentElement.style.colorScheme = theme;
    document.documentElement.style.backgroundColor = sessionColors[theme].bg;
    document.title = "Breathly";
  }, [theme]);
  function start() {
    if (voice !== "disabled") unlockSound();
    navigation.navigate("Exercise", { ribbonMs: snapshot() });
  }
  return (
    <main className={"web-home " + theme} data-testid="home.screen">
      <header>
        <a href="/" title="Back to the Breathly website">
          <img src={mark} width={34} height={34} alt="" />
          Breathly
        </a>
        <button
          type="button"
          data-testid="home.customize"
          disabled={blocked}
          onClick={() => navigation.navigate("Settings")}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
            <circle cx="8.5" cy="7" r="2.5" />
            <circle cx="15.5" cy="17" r="2.5" />
          </svg>{" "}
          Settings
        </button>
      </header>
      <div className="setup">
        <div>
          <h1>
            <button
              type="button"
              data-testid="home.pattern"
              disabled={blocked}
              aria-label={name + ", choose pattern"}
              onClick={() =>
                navigation.navigate("Settings", {
                  screen: "SettingsPatternPicker",
                  params: { fromHome: true },
                })
              }
            >
              <span>{name}</span>
              <Chevron />
            </button>
          </h1>
          <div className="timings">
            {steps
              .map((n, i) => (n ? captions[i] + " " + n / 1000 + "s" : null))
              .filter(Boolean)
              .join("  ·  ")}
          </div>
        </div>
        <Strand steps={steps} drift={drift} />
        <div className="panel">
          <SettingsRecovery />
          <div className="choices">
            <label>
              Target time
              <span>
                {timeLimit ? timeLimit / 60000 + " min" : "No limit"} <Chevron />
              </span>
              <select
                data-testid="home.timer"
                aria-label="Target time"
                value={timeLimit}
                disabled={blocked}
                onChange={(e) => settings.setTimeLimit(Number(e.target.value))}
              >
                {limits.map((ms) => (
                  <option key={ms} value={ms}>
                    {ms ? ms / 60000 + " min" : "No limit"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sound
              <span>
                {guideLabels[voice]} <Chevron />
              </span>
              <select
                data-testid="home.sound"
                aria-label="Sound"
                value={voice}
                disabled={blocked}
                onChange={(e) => {
                  const choice = guidedBreathingModes.find((id) => id === e.target.value);
                  if (choice) settings.setGuidedBreathingVoice(choice);
                }}
              >
                {guidedBreathingModes.map((id) => (
                  <option key={id} value={id}>
                    {guideLabels[id]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="estimate" aria-live="polite">
            {!timeLimit ? "Stop whenever you like." : (estimate?.text ?? "")}
          </p>
          <button type="button" className="begin" data-testid="home.start-session" onClick={start}>
            <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
              <path fill="currentColor" d="M4 1 17 9 4 17Z" />
            </svg>
            Start session
          </button>
          <p className="tip">Keep this tab visible during your session.</p>
        </div>
      </div>
    </main>
  );
}
