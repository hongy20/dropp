import "./settings.css";
import { detectHtmlInCanvas } from "./gl/featureDetect";
import {
  type OptionCapability,
  type PortraitLayout,
  type ReaderTheme,
  type TransitionMode,
  evaluateSettingsCapabilities,
  readSettings,
  sanitizeReturnUrl,
  writeSettings,
} from "./settingsStore";

interface CapabilityProbeSummary {
  readonly supportsViewTimeline: boolean;
  readonly supportsHtmlInCanvas: boolean;
  readonly supportsOrientation: boolean;
  readonly missingHtmlInCanvas: readonly string[];
}

function probeBrowserCapabilities(): CapabilityProbeSummary {
  const supportsViewTimeline =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("animation-timeline", "view()");
  const supportsOrientation =
    typeof window !== "undefined" && typeof window.DeviceOrientationEvent !== "undefined";

  const probeCanvas = document.createElement("canvas");
  probeCanvas.setAttribute("content", "drawable");
  const htmlInCanvasResult = detectHtmlInCanvas(probeCanvas);

  if (htmlInCanvasResult.supported) {
    htmlInCanvasResult.gl.getExtension("WEBGL_lose_context")?.loseContext();
    return {
      supportsViewTimeline,
      supportsHtmlInCanvas: true,
      supportsOrientation,
      missingHtmlInCanvas: [],
    };
  }

  return {
    supportsViewTimeline,
    supportsHtmlInCanvas: false,
    supportsOrientation,
    missingHtmlInCanvas: htmlInCanvasResult.missing,
  };
}

function applyInputCapability(
  input: HTMLInputElement | null,
  descId: string,
  reasonId: string,
  capability: OptionCapability,
): void {
  const reasonEl = document.getElementById(reasonId);
  const wrapper = input?.closest<HTMLElement>(".setting-option") ?? null;
  if (!input || !reasonEl) {
    return;
  }

  input.disabled = capability.disabled;
  wrapper?.classList.toggle("setting-option--disabled", capability.disabled);

  if (capability.disabled && capability.reason) {
    reasonEl.textContent = capability.reason;
    reasonEl.hidden = false;
    input.setAttribute("aria-describedby", `${descId} ${reasonId}`);
  } else {
    reasonEl.textContent = "";
    reasonEl.hidden = true;
    input.setAttribute("aria-describedby", descId);
  }
}

function applyOptionCapability(
  groupName: "mode" | "portraitLayout",
  value: string,
  descId: string,
  reasonId: string,
  capability: OptionCapability,
): void {
  const input = document.querySelector<HTMLInputElement>(
    `input[name="${groupName}"][value="${value}"]`,
  );
  applyInputCapability(input, descId, reasonId, capability);
}

function setupReturnLink(): void {
  const backLink = document.getElementById("settings-back");
  const backLabel = document.getElementById("settings-back-label");
  if (!(backLink instanceof HTMLAnchorElement)) {
    return;
  }

  const rawReturn = new URLSearchParams(window.location.search).get("return");
  const safeReturn = sanitizeReturnUrl(rawReturn);
  backLink.href = safeReturn;

  if (backLabel) {
    backLabel.textContent = safeReturn.startsWith("./reader.html")
      ? "Back to reader"
      : "Back to library";
  }
}

function hydrateSelectedInputs(): void {
  const settings = readSettings();
  const modeInput = document.querySelector<HTMLInputElement>(
    `input[name="mode"][value="${settings.mode}"]`,
  );
  if (modeInput) {
    modeInput.checked = true;
  }

  const layoutInput = document.querySelector<HTMLInputElement>(
    `input[name="portraitLayout"][value="${settings.portraitLayout}"]`,
  );
  if (layoutInput) {
    layoutInput.checked = true;
  }

  const themeInput = document.querySelector<HTMLInputElement>(
    `input[name="theme"][value="${settings.theme}"]`,
  );
  if (themeInput) {
    themeInput.checked = true;
  }

  const motionInput = document.getElementById("setting-motion-lighting");
  if (motionInput instanceof HTMLInputElement) {
    motionInput.checked = settings.motionLighting;
  }
}

setupReturnLink();
hydrateSelectedInputs();

const browserCaps = probeBrowserCapabilities();
const portraitQuery = window.matchMedia("(orientation: portrait)");

function refreshCapabilities(): void {
  const caps = evaluateSettingsCapabilities({
    supportsViewTimeline: browserCaps.supportsViewTimeline,
    supportsHtmlInCanvas: browserCaps.supportsHtmlInCanvas,
    supportsOrientation: browserCaps.supportsOrientation,
    missingHtmlInCanvas: browserCaps.missingHtmlInCanvas,
    isPortrait: portraitQuery.matches,
  });

  applyOptionCapability("mode", "slide", "mode-slide-desc", "mode-slide-reason", caps.mode.slide);
  applyOptionCapability("mode", "stack", "mode-stack-desc", "mode-stack-reason", caps.mode.stack);
  applyOptionCapability("mode", "curl", "mode-curl-desc", "mode-curl-reason", caps.mode.curl);
  applyOptionCapability(
    "portraitLayout",
    "horizontal",
    "layout-horizontal-desc",
    "layout-horizontal-reason",
    caps.portraitLayout.horizontal,
  );
  applyOptionCapability(
    "portraitLayout",
    "vertical",
    "layout-vertical-desc",
    "layout-vertical-reason",
    caps.portraitLayout.vertical,
  );
  const motionInput = document.getElementById("setting-motion-lighting");
  applyInputCapability(
    motionInput instanceof HTMLInputElement ? motionInput : null,
    "motion-lighting-desc",
    "motion-lighting-reason",
    caps.motionLighting,
  );
}

refreshCapabilities();
portraitQuery.addEventListener("change", refreshCapabilities);

const form = document.getElementById("settings-form");
const statusEl = document.getElementById("settings-status");

async function handleMotionLightingToggle(input: HTMLInputElement): Promise<void> {
  if (!input.checked) {
    writeSettings({ motionLighting: false });
    if (statusEl) {
      statusEl.textContent = "Preferences saved.";
    }
    return;
  }

  const orientationCtor = (
    window as unknown as {
      DeviceOrientationEvent?: { requestPermission?: () => Promise<"granted" | "denied"> };
    }
  ).DeviceOrientationEvent;

  if (typeof orientationCtor?.requestPermission === "function") {
    try {
      const permission = await orientationCtor.requestPermission();
      if (permission !== "granted") {
        input.checked = false;
        writeSettings({ motionLighting: false });
        if (statusEl) {
          statusEl.textContent = "Motion sensor permission was denied.";
        }
        return;
      }
    } catch {
      input.checked = false;
      writeSettings({ motionLighting: false });
      if (statusEl) {
        statusEl.textContent = "Motion sensor permission was denied.";
      }
      return;
    }
  }

  writeSettings({ motionLighting: true });
  if (statusEl) {
    statusEl.textContent = "Preferences saved.";
  }
}

form?.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.disabled) {
    return;
  }

  if (target.name === "mode") {
    writeSettings({ mode: target.value as TransitionMode });
  } else if (target.name === "portraitLayout") {
    writeSettings({ portraitLayout: target.value as PortraitLayout });
  } else if (target.name === "theme") {
    writeSettings({ theme: target.value as ReaderTheme });
  } else if (target.name === "motionLighting") {
    void handleMotionLightingToggle(target);
    return;
  } else {
    return;
  }

  if (statusEl) {
    statusEl.textContent = "Preferences saved.";
  }
});
