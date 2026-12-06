import { TonConnectUI } from "@tonconnect/ui";

const ALLOWED = "UQAYH5Et4bLNgegfxvQDaULqIg74jjFvxkxFcG44sqLnY0PQ";
const el = (id) => document.getElementById(id);
el("allowed").textContent = ALLOWED;

try {
  const tc = new TonConnectUI({
    manifestUrl: new URL("tonconnect-manifest.json", window.location.href).href,
    buttonRootId: "tonconnect-button"
  });
  tc.onStatusChange((wallet) => {
    const buy = el("buy"), sell = el("sell");
    if (!wallet) {
      el("wallet").textContent = "کیف پول قطع شد.";
      el("status").textContent = "برای اتصال، دکمهٔ Tonkeeper را بزن.";
      buy.disabled = true; sell.disabled = true;
      return;
    }
    el("wallet").textContent = "کیف پول متصل شد: " + wallet.account.address;
    el("status").className = "ok";
    el("status").textContent = "اتصال برقرار است. سواپ تا تکمیل مرحلهٔ بعدی غیرفعال می‌ماند.";
  });
} catch (error) {
  el("status").className = "error";
  el("status").textContent = "خطای اتصال Tonkeeper: " + error.message;
}