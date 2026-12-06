import { TonConnectUI } from "@tonconnect/ui";
import { Address, toNano } from "@ton/ton";
import { Client, dexFactory } from "@ston-fi/sdk";
import { StonApiClient } from "@ston-fi/api";

const ALLOWED = "UQAYH5Et4bLNgegfxvQDaULqIg74jjFvxkxFcG44sqLnY0PQ";
const USDT = "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs";
const MAX_TRADE_USDT = 10;
const SLIPPAGE = "0.01"; // 1%
const allowedFriendly = Address.parse(ALLOWED).toString({ urlSafe: true, bounceable: false });
const api = new StonApiClient();
const ton = new Client({ endpoint: "https://toncenter.com/api/v2/jsonRPC" });
const manifestUrl = new URL("tonconnect-manifest.json", window.location.href).href;
const tc = new TonConnectUI({ manifestUrl, buttonRootId: "tonconnect-button" });

const el = (id) => document.getElementById(id);
el("allowed").textContent = ALLOWED;
let connected = false;
let lastPrice = null;

function setStatus(message, kind = "warn") {
  el("status").className = kind;
  el("status").textContent = message;
}
function friendly(address) {
  return Address.parse(address).toString({ urlSafe: true, bounceable: false });
}
function setReady(ready) {
  el("buy").disabled = !ready;
  el("sell").disabled = !ready;
}
async function quote(offerAddress, askAddress, offerUnits) {
  return api.simulateSwap({ offerAddress, askAddress, offerUnits: String(offerUnits), slippageTolerance: SLIPPAGE });
}
async function refreshPrice() {
  try {
    const sim = await quote("ton", USDT, toNano("1"));
    lastPrice = Number(sim.minAskUnits) / 1e6;
    el("price").textContent = lastPrice.toFixed(4);
  } catch (error) {
    setStatus("قیمت از STON.fi دریافت نشد: " + error.message, "error");
  }
}
async function sendTonConnect(params) {
  if (!tc.account || friendly(tc.account.address) !== allowedFriendly) throw new Error("کیف پول مجاز متصل نیست.");
  const message = {
    address: params.to.toString({ urlSafe: true, bounceable: true }),
    amount: params.value.toString(),
    payload: params.body ? params.body.toBoc().toString("base64") : undefined
  };
  // This opens Tonkeeper. Nothing is broadcast until the wallet user approves.
  await tc.sendTransaction({ validUntil: Math.floor(Date.now() / 1000) + 300, messages: [message] });
}
async function buyTon() {
  try {
    setStatus("در حال ساخت درخواست واقعی خرید؛ سپس Tonkeeper از تو تأیید می‌خواهد.");
    const sim = await quote(USDT, "ton", BigInt(MAX_TRADE_USDT * 1e6));
    const contracts = dexFactory(sim.router);
    const router = ton.open(contracts.Router.create(sim.router.address));
    const proxyTon = contracts.pTON.create(sim.router.ptonMasterAddress);
    const params = await router.getSwapJettonToTonTxParams({
      userWalletAddress: Address.parse(tc.account.address),
      offerJettonAddress: sim.offerAddress, offerAmount: sim.offerUnits,
      minAskAmount: sim.minAskUnits, proxyTon, queryId: Date.now()
    });
    await sendTonConnect(params);
    setStatus("درخواست به Tonkeeper ارسال شد. وضعیت نهایی را در Tonkeeper بررسی کن.", "ok");
  } catch (error) { setStatus("خرید ارسال نشد: " + error.message, "error"); }
}
async function sellTon() {
  try {
    if (!lastPrice) throw new Error("قیمت هنوز آماده نیست.");
    setStatus("در حال ساخت درخواست واقعی فروش؛ سپس Tonkeeper از تو تأیید می‌خواهد.");
    const tonAmount = MAX_TRADE_USDT / lastPrice;
    const sim = await quote("ton", USDT, toNano(String(tonAmount)));
    const contracts = dexFactory(sim.router);
    const router = ton.open(contracts.Router.create(sim.router.address));
    const proxyTon = contracts.pTON.create(sim.router.ptonMasterAddress);
    const params = await router.getSwapTonToJettonTxParams({
      userWalletAddress: Address.parse(tc.account.address),
      offerAmount: sim.offerUnits, minAskAmount: sim.minAskUnits,
      askJettonAddress: sim.askAddress, proxyTon, queryId: Date.now()
    });
    await sendTonConnect(params);
    setStatus("درخواست به Tonkeeper ارسال شد. وضعیت نهایی را در Tonkeeper بررسی کن.", "ok");
  } catch (error) { setStatus("فروش ارسال نشد: " + error.message, "error"); }
}
tc.onStatusChange((wallet) => {
  if (!wallet) { connected = false; setReady(false); el("wallet").textContent = "کیف پول قطع شد."; return; }
  const selected = friendly(wallet.account.address);
  el("wallet").textContent = "کیف پول متصل: " + selected;
  connected = selected === allowedFriendly;
  setReady(connected);
  setStatus(connected ? "کیف پول درست متصل شد. فقط با زدن دکمه، درخواست سواپ ساخته می‌شود." : "این کیف پول با آدرس مجاز یکی نیست؛ سواپ غیرفعال شد.", connected ? "ok" : "error");
});
el("buy").onclick = buyTon;
el("sell").onclick = sellTon;
await refreshPrice();
setInterval(refreshPrice, 60_000);