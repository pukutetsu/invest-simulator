import {feedbackConfig} from "./feedback-config.mjs";
const {projectUrl, publishableKey, privacyContact} = feedbackConfig;
const enabled = Boolean(projectUrl && publishableKey.startsWith("sb_publishable_") && privacyContact);
const language = document.documentElement.lang === "en" ? "en" : "ja";
const t = (ja, en) => language === "en" ? en : ja;
const sourceValue = new URLSearchParams(location.search).get("utm_source");
const referral = sourceValue
  ? ["x", "instagram", "youtube", "tiktok"].includes(sourceValue) ? sourceValue : "other"
  : "direct";
const consentKey = "invest-analytics-consent-v1";
const consent = document.getElementById("analytics-consent");
let openingCounted = false;
let allowed = false;

async function send(name, body) {
  const url = new URL("/rest/v1/rpc/" + name, projectUrl);
  const result = await fetch(url, {
    method: "POST",
    headers: {"Content-Type": "application/json", apikey: publishableKey},
    body: JSON.stringify(body),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  });
  if (!result.ok) throw new Error("Submission failed");
}

export function recordUsage(event) {
  if (!enabled || !allowed || (event === "open" && openingCounted)) return;
  if (event === "open") openingCounted = true;
  send("invest_record_event", {
    event_name: event, site_language: language, referral,
    screen_size: matchMedia("(max-width: 600px)").matches ? "small" : "large",
  }).catch(() => {});
}

if (enabled) {
  document.getElementById("feedback-controls").hidden = false;
  document.getElementById("feedback-pending").hidden = true;
  const contact = document.getElementById("privacy-contact");
  contact.href = privacyContact;
  contact.hidden = false;
  try { allowed = localStorage.getItem(consentKey) === "yes"; } catch {}
  consent.checked = allowed;
  consent.addEventListener("change", () => {
    allowed = consent.checked;
    try { localStorage.setItem(consentKey, allowed ? "yes" : "no"); } catch {}
    if (allowed) recordUsage("open");
  });
  recordUsage("open");
  const form = document.getElementById("feedback-form");
  const status = document.getElementById("feedback-status");
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const values = new FormData(form);
    const comments = String(values.get("message")).trim();
    if (!comments) {
      status.textContent = t("内容を書いてください。", "Enter your feedback.");
      return;
    }
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      await send("invest_send_feedback", {site_language: language, category: values.get("topic"), comments});
      form.reset();
      status.textContent = t("送信しました。", "Thanks for your feedback.");
    } catch {
      status.textContent = t("送信できませんでした。時間を置いて再度お試しください。", "Could not send your feedback. Please try again later.");
    } finally {
      button.disabled = false;
    }
  });
}
