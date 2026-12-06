import { TonConnectUI } from "@tonconnect/ui";
import { Address } from "@ton/ton";

const ALLOWED = "UQAYH5Et4bLNgegfxvQDaULqIg74jjFvxkxFcG44sqLnY0PQ";
const USDT = "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs";
const MAX_TRADE_USDT = 10;
const el = (id) => document.getElementById(id);
const allowedFriendly = Address.parse(ALLOWED).toString({ urlSafe: true, bounceable: false });
const tc = new TonConnectUI({ manifestUrl: new URL("tonconnect-manifest.json", window.location.href).href, buttonRootId: "tonconnect-button" });
el("allowed").textContent = ALLOWED;
let lastPrice = null;
function setStatus(message, kind = "warn") { el("status").className = kind; el("status").textContent = message; }
function friendly(address) { return Address.parse(address).toString({ urlSafe: true, bounceable: false }); }
function setReady(ready) { el("buy").disabled = !ready; el("sell").disabled = !ready; }
async function dex() {
  const [{ StonApiClient }, { dexFactory }, ton] = await Promise.all([
    import("@ston-fi/api"), import("@ston-fi/sdk"), import("@ton/ton")
  ]);
  return { api: new StonApiClient(), dexFactory, ...ton };
}
async function quote(offerAddress, askAddress, offerUnits) {
  const { api } = await dex();
  return api.simulateSwap({ offerAddress, askAddress, offerUnits: String(offerUnits), slippageTolerance: "0.01" });
}
async function refreshPrice() {
  try {
    const { toNano } = await import("@ton/ton");
    const sim = await quote("ton", USDT, toNano("1"));
    lastPrice = Number(sim.minAskUnits) / 1e6;
    el("price").textContent = lastPrice.toFixed(4);
  } catch (_) { el("price").textContent = "در دسترس نیست"; }
}
async function sendTonConnect(params) {
  if (!tc.account || friendly(tc.account.address) !== allowedFriendly) throw new Error("کیف پول مجاز متصل نیست.");
  return tc.sendTransaction({ validUntil: Math.floor(Date.now()/1000)+300, messages: [{
    address: params.to.toString({ urlSafe: true, bounceable: true }),
    amount: params.value.toString(), payload: params.body ? params.body.toBoc().toString("base64") : undefined
  }]});
}
async function buyTon() {
  try {
    setStatus("در حال ساخت درخواست واقعی خرید؛ سپس Tonkeeper از تو تأیید می‌خواهد.");
    const { TonClient } = await dex();
    const sim = await quote(USDT, "ton", BigInt(MAX_TRADE_USDT * 1e6));
    const { dexFactory } = await dex(), contracts = dexFactory(sim.router);
    const router = new TonClient({ endpoint:"https://toncenter.com/api/v2/jsonRPC" }).open(contracts.Router.create(sim.router.address));
    const params = await router.getSwapJettonToTonTxParams({ userWalletAddress:Address.parse(tc.account.address), offerJettonAddress:sim.offerAddress, offerAmount:sim.offerUnits, minAskAmount:sim.minAskUnits, proxyTon:contracts.pTON.create(sim.router.ptonMasterAddress), queryId:Date.now() });
    await sendTonConnect(params); setStatus("درخواست به Tonkeeper ارسال شد. وضعیت نهایی را در Tonkeeper بررسی کن.", "ok");
  } catch (e) { setStatus("خرید ارسال نشد: "+e.message, "error"); }
}
async function sellTon() {
  try {
    if (!lastPrice) throw new Error("قیمت هنوز آماده نیست.");
    setStatus("در حال ساخت درخواست واقعی فروش؛ سپس Tonkeeper از تو تأیید می‌خواهد.");
    const { TonClient, toNano, dexFactory } = await dex();
    const sim = await quote("ton", USDT, toNano(String(MAX_TRADE_USDT / lastPrice)));
    const contracts = dexFactory(sim.router);
    const router = new TonClient({ endpoint:"https://toncenter.com/api/v2/jsonRPC" }).open(contracts.Router.create(sim.router.address));
    const params = await router.getSwapTonToJettonTxParams({ userWalletAddress:Address.parse(tc.account.address), offerAmount:sim.offerUnits, minAskAmount:sim.minAskUnits, askJettonAddress:sim.askAddress, proxyTon:contracts.pTON.create(sim.router.ptonMasterAddress), queryId:Date.now() });
    await sendTonConnect(params); setStatus("درخواست به Tonkeeper ارسال شد. وضعیت نهایی را در Tonkeeper بررسی کن.", "ok");
  } catch (e) { setStatus("فروش ارسال نشد: "+e.message, "error"); }
}
tc.onStatusChange((wallet) => {
  if (!wallet) { setReady(false); el("wallet").textContent="کیف پول قطع شد."; return; }
  const correct = friendly(wallet.account.address) === allowedFriendly;
  el("wallet").textContent = "کیف پول متصل: "+friendly(wallet.account.address);
  setReady(correct); setStatus(correct ? "کیف پول درست متصل شد. فقط با زدن دکمه، درخواست سواپ ساخته می‌شود." : "این کیف پول با آدرس مجاز یکی نیست؛ سواپ غیرفعال شد.", correct ? "ok" : "error");
});
el("buy").onclick=buyTon; el("sell").onclick=sellTon; refreshPrice(); setInterval(refreshPrice,60000);