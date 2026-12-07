import { Buffer } from "buffer";
globalThis.Buffer ??= Buffer;
import { TonConnectUI } from "@tonconnect/ui";

const ALLOWED = "UQAYH5Et4bLNgegfxvQDaULqIg74jjFvxkxFcG44sqLnY0PQ";
const USDT = "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs";
const TRADE_USDT = 10;
const SLIPPAGE = "0.01";
const el = (id) => document.getElementById(id);
el("allowed").textContent = ALLOWED;

const tc = new TonConnectUI({
  manifestUrl: new URL("tonconnect-manifest.json", window.location.href).href,
  buttonRootId: "tonconnect-button"
});
let walletAddress = null;
let price = null;
let modules = null;
function setStatus(text, cls = "warn") { el("status").className = cls; el("status").textContent = text; }
function setButtons(on) { el("buy").disabled = !on; el("sell").disabled = !on; }
async function sdk() {
  if (modules) return modules;
  const [{ StonApiClient }, { dexFactory }, ton] = await Promise.all([
    import("@ston-fi/api"), import("@ston-fi/sdk"), import("@ton/ton")
  ]);
  modules = { api: new StonApiClient(), dexFactory, ...ton };
  return modules;
}
async function simulate(offerAddress, askAddress, offerUnits) {
  const { api } = await sdk();
  return api.simulateSwap({ offerAddress, askAddress, offerUnits: String(offerUnits), slippageTolerance: SLIPPAGE });
}
async function updatePrice() {
  if (!walletAddress) return;
  try {
    const { toNano } = await sdk();
    const q = await simulate("ton", USDT, toNano("1"));
    price = Number(q.minAskUnits) / 1e6;
    el("price").textContent = price.toFixed(4);
  } catch (e) { el("price").textContent = "در دسترس نیست"; }
}
async function requestTonkeeper(params) {
  const { Address } = await sdk();
  if (!walletAddress) throw new Error("کیف پول متصل نیست.");
  await tc.sendTransaction({
    validUntil: Math.floor(Date.now() / 1000) + 300,
    messages: [{
      address: params.to.toString({ urlSafe: true, bounceable: true }),
      amount: params.value.toString(),
      payload: params.body ? params.body.toBoc().toString("base64") : undefined
    }]
  });
}
async function buyTon() {
  try {
    setStatus("قیمت و مسیر خرید واقعی در حال دریافت است…");
    const { Address, TonClient, dexFactory } = await sdk();
    const sim = await simulate(USDT, "ton", BigInt(TRADE_USDT * 1e6));
    const contracts = dexFactory(sim.router);
    const client = new TonClient({ endpoint: "https://toncenter.com/api/v2/jsonRPC" });
    const router = client.open(contracts.Router.create(sim.router.address));
    const params = await router.getSwapJettonToTonTxParams({
      userWalletAddress: Address.parse(walletAddress),
      offerJettonAddress: sim.offerAddress, offerAmount: sim.offerUnits,
      minAskAmount: sim.minAskUnits, proxyTon: contracts.pTON.create(sim.router.ptonMasterAddress),
      queryId: Date.now()
    });
    setStatus("Tonkeeper اکنون درخواست خرید واقعی را نمایش می‌دهد؛ فقط اگر مبلغ و جزئیات درست بود تأیید کن.");
    await requestTonkeeper(params);
    setStatus("درخواست به Tonkeeper ارسال شد. وضعیت نهایی را داخل کیف پول بررسی کن.", "ok");
  } catch (e) { setStatus("خرید ارسال نشد: " + e.message, "error"); }
}
async function sellTon() {
  try {
    if (!price) throw new Error("قیمت آماده نیست؛ چند ثانیه صبر کن.");
    setStatus("قیمت و مسیر فروش واقعی در حال دریافت است…");
    const { Address, TonClient, dexFactory, toNano } = await sdk();
    const sim = await simulate("ton", USDT, toNano(String(TRADE_USDT / price)));
    const contracts = dexFactory(sim.router);
    const client = new TonClient({ endpoint: "https://toncenter.com/api/v2/jsonRPC" });
    const router = client.open(contracts.Router.create(sim.router.address));
    const params = await router.getSwapTonToJettonTxParams({
      userWalletAddress: Address.parse(walletAddress),
      offerAmount: sim.offerUnits, minAskAmount: sim.minAskUnits, askJettonAddress: sim.askAddress,
      proxyTon: contracts.pTON.create(sim.router.ptonMasterAddress), queryId: Date.now()
    });
    setStatus("Tonkeeper اکنون درخواست فروش واقعی را نمایش می‌دهد؛ فقط اگر مبلغ و جزئیات درست بود تأیید کن.");
    await requestTonkeeper(params);
    setStatus("درخواست به Tonkeeper ارسال شد. وضعیت نهایی را داخل کیف پول بررسی کن.", "ok");
  } catch (e) { setStatus("فروش ارسال نشد: " + e.message, "error"); }
}
tc.onStatusChange(async (wallet) => {
  setButtons(false);
  if (!wallet) {
    walletAddress = null;
    el("wallet").textContent = "کیف پول قطع شد.";
    setStatus("برای اتصال، دکمهٔ Tonkeeper را بزن.");
    return;
  }
  try {
    const { Address } = await sdk();
    const correct = Address.parse(wallet.account.address).toRawString() === Address.parse(ALLOWED).toRawString();
    el("wallet").textContent = "کیف پول متصل شد: " + wallet.account.address;
    if (!correct) { setStatus("این آدرس با کیف پول مجاز یکی نیست؛ سواپ غیرفعال است.", "error"); return; }
    walletAddress = wallet.account.address;
    setStatus("اتصال درست است. هر دکمه فقط درخواست سواپ می‌سازد و Tonkeeper تأیید نهایی را می‌گیرد.", "ok");
    setButtons(true);
    updatePrice();
  } catch (e) { setStatus("بررسی کیف پول انجام نشد: " + e.message, "error"); }
});
el("buy").onclick = buyTon;
el("sell").onclick = sellTon;