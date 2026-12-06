import { TonConnectUI } from "@tonconnect/ui";
import { Address, TonClient, toNano } from "@ton/ton";
import { dexFactory } from "@ston-fi/sdk";
import { StonApiClient } from "@ston-fi/api";

const ALLOWED = "UQAYH5Et4bLNgegfxvQDaULqIg74jjFvxkxFcG44sqLnY0PQ";
const USDT = "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs";
const MAX_TRADE_USDT = 10;
const SLIPPAGE = "0.01";
const el = (id) => document.getElementById(id);
const allowedFriendly = Address.parse(ALLOWED).toString({ urlSafe: true, bounceable: false });
const manifestUrl = new URL("tonconnect-manifest.json", window.location.href).href;
const tc = new TonConnectUI({ manifestUrl, buttonRootId: "tonconnect-button" });
el("allowed").textContent = ALLOWED;
let lastPrice = null;
let api;
let ton;

function setStatus(message, kind = "warn") { el("status").className = kind; el("status").textContent = message; }
function friendly(address) { return Address.parse(address).toString({ urlSafe: true, bounceable: false }); }
function setReady(ready) { el("buy").disabled = !ready; el("sell").disabled = !ready; }
function sdk() {
  if (!api) api = new StonApiClient();
  if (!ton) ton = new TonClient({ endpoint: "https://toncenter.com/api/v2/jsonRPC" });
  return { api, ton };
}
async function quote(offerAddress, askAddress, offerUnits) {
  return sdk().api.simulateSwap({ offerAddress, askAddress, offerUnits: String(offerUnits), slippageTolerance: SLIPPAGE });
}
async function refreshPrice() {
  try {
    const sim = await quote("ton", USDT, toNano("1"));
    lastPrice = Number(sim.minAskUnits) / 1e6;
    el("price").textContent = lastPrice.toFixed(4);
  } catch (error) { setStatus("قیمت از STON.fi دریافت نشد: " + error.message, "error"); }
}
async function sendTonConnect(params) {
  if (!tc.account || friendly(tc.account.address) !== allowedFriendly) throw new Error("کیف پول مجاز متصل نیست.");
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
    setStatus("در حال ساخت درخواست واقعی خرید؛ سپس Tonkeeper از تو تأیید می‌خواهد.");
    const sim = await quote(USDT, "ton", BigInt(MAX_TRADE_USDT * 1e6));
    const contracts = dexFactory(sim.router);
    const router = sdk().ton.open(contracts.Router.create(sim.router.address));
    const proxyTon = contracts.pTON.create(sim.router.ptonMasterAddress);
    const params = await router.getSwapJettonToTonTxParams({
      userWalletAddress: Address.parse(tc.account.address), offerJettonAddress: sim.offerAddress,
      offerAmount: sim.offerUnits, minAskAmount: sim.minAskUnits, proxyTon, queryId: Date.now()
    });
    await sendTonConnect(params);
    setStatus("درخواست به Tonkeeper ارسال شد. وضعیت نهایی را در Tonkeeper بررسی کن.", "ok");
  } catch (error) { setStatus("خرید ارسال نشد: " + error.message, "error"); }
}
async function sellTon() {
  try {
    if (!lastPrice) throw new Error("قیمت هنوز آماده نیست.");
    setStatus("در حال ساخت درخواست واقعی فروش؛ سپس Tonkeeper از تو تأیید می‌خواهد.");
    const sim = await quote("ton", USDT, toNano(String(MAX_TRADE_USDT / lastPrice)));
    const contracts = dexFactory(sim.router);
    const router = sdk().ton.open(contracts.Router.create(sim.router.address));
    const proxyTon = contracts.pTON.create(sim.router.ptonMasterAddress);
    const params = await router.getSwapTonToJettonTxParams({
      userWalletAddress: Address.parse(tc.account.address), offerAmount: sim.offerUnits,
      minAskAmount: sim.minAskUnits, askJettonAddress: sim.askAddress, proxyTon, queryId: Date.now()
    });
    await sendTonConnect(params);
    setStatus("درخواست به Tonkeeper ارسال شد. وضعیت نهایی را در Tonkeeper بررسی کن.", "ok");
  } catch (error) { setStatus("فروش ارسال نشد: " + error.message, "error"); }
}
tc.onStatusChange((wallet) => {
  if (!wallet) { setReady(false); el("wallet").textContent = "کیف پول قطع شد."; return; }
  const correct = friendly(wallet.account.address) === allowedFriendly;
  el("wallet").textContent = "کیف پول متصل: " + friendly(wallet.account.address);
  setReady(correct);
  setStatus(correct ? "کیف پول درست متصل شد. فقط با زدن دکمه، درخواست سواپ ساخته می‌شود." : "این کیف پول با آدرس مجاز یکی نیست؛ سواپ غیرفعال شد.", correct ? "ok" : "error");
});
el("buy").onclick = buyTon;
el("sell").onclick = sellTon;
refreshPrice();
setInterval(refreshPrice, 60_000);