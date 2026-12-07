import { TonConnectUI } from "@tonconnect/ui";

const ALLOWED = "UQAYH5Et4bLNgegfxvQDaULqIg74jjFvxkxFcG44sqLnY0PQ";
const el = (id) => document.getElementById(id);
el("allowed").textContent = ALLOWED;
const tc = new TonConnectUI({
  manifestUrl: new URL("tonconnect-manifest.json", window.location.href).href,
  buttonRootId: "tonconnect-button"
});
tc.onStatusChange((wallet) => {
  if (!wallet) {
    el("wallet").textContent = "کیف پول قطع شد.";
    el("status").textContent = "برای اتصال، دکمهٔ Tonkeeper را بزن.";
    return;
  }
  el("wallet").textContent = "کیف پول متصل شد: " + wallet.account.address;
  el("status").className = "ok";
  el("status").textContent = "اتصال برقرار است. بخش تحلیل خودکار در حال بازسازی است؛ هنوز هیچ معامله‌ای ارسال نمی‌شود.";
});