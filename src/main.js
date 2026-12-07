(async () => {
const { Buffer } = await import("buffer");
if (!globalThis.Buffer) globalThis.Buffer = Buffer;
const { TonConnectUI } = await import("@tonconnect/ui");

const ALLOWED="UQAYH5Et4bLNgegfxvQDaULqIg74jjFvxkxFcG44sqLnY0PQ", USDT="EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs";
const TRADE_USDT=10, SLIPPAGE="0.01", KEY="ton-bot-analysis-v1";
const el=id=>document.getElementById(id); el("allowed").textContent=ALLOWED;
const tc=new TonConnectUI({manifestUrl:new URL("tonconnect-manifest.json",window.location.href).href,buttonRootId:"tonconnect-button"});
let walletAddress=null, price=null, modules=null;
let state=JSON.parse(localStorage.getItem(KEY)||'{"prices":[],"position":"TON","lastRequest":0}');
function save(){localStorage.setItem(KEY,JSON.stringify(state));}
function status(t,c="warn"){el("status").className=c;el("status").textContent=t;}
function buttons(v){el("buy").disabled=!v;el("sell").disabled=!v;}
async function sdk(){if(modules)return modules;const[{StonApiClient},{dexFactory},ton]=await Promise.all([import("@ston-fi/api"),import("@ston-fi/sdk"),import("@ton/ton")]);return modules={api:new StonApiClient(),dexFactory,...ton};}
async function quote(a,b,u){const{api}=await sdk();return api.simulateSwap({offerAddress:a,askAddress:b,offerUnits:String(u),slippageTolerance:SLIPPAGE});}
function analyse(p){
  let a=Math.log(p[0]),v=0,P=1e-4, b=a,w=0,Q=1e-4;
  for(const value of p.slice(1)){const z=Math.log(value);let pred=a+v,S=P+1e-4,k=P/S;a=pred+k*(z-pred);v=.85*v+.15*(a-pred);P=(1-k)*P+1e-6;let pred2=b+w,S2=Q+1e-4+2.25e-6,l=Q/S2;b=pred2+l*(z-pred2);w=.85*w+.15*(b-pred2);Q=(1-l)*Q+1e-6;}
  const z1=(Math.log(p.at(-1))-a)/Math.sqrt(P+1e-4),z2=(Math.log(p.at(-1))-b)/Math.sqrt(Q+1.0225e-4);
  return {buy:v>0&&w>0&&z1>=1.25&&z2>=1.25,sell:v<0||w<0||z1<=-.25||z2<=-.25,z1,z2};
}
async function refresh(){
  if(!walletAddress)return;
  try{const{toNano}=await sdk(),q=await quote("ton",USDT,toNano("1"));price=Number(q.minAskUnits)/1e6;el("price").textContent=price.toFixed(4);
    state.prices.push(price);state.prices=state.prices.slice(-120);save();el("samples").textContent=state.prices.length+"/40";
    if(state.prices.length<40){el("signal").textContent="در حال جمع‌آوری داده";return;}
    const s=analyse(state.prices), signal=s.buy?"خرید":s.sell?"فروش":"نگهداری";el("signal").textContent=signal;
    if(!el("auto").checked||Date.now()-state.lastRequest<600000)return;
    if(s.buy&&state.position==="USDT")await buy(true);
    if(s.sell&&state.position==="TON")await sell(true);
  }catch(e){el("price").textContent="در دسترس نیست";}
}
async function send(p){if(!walletAddress)throw Error("کیف پول متصل نیست.");await tc.sendTransaction({validUntil:Math.floor(Date.now()/1000)+300,messages:[{address:p.to.toString({urlSafe:true,bounceable:true}),amount:p.value.toString(),payload:p.body?p.body.toBoc().toString("base64"):undefined}]});}
async function buy(auto=false){try{status(auto?"سیگنال خرید پیدا شد؛ Tonkeeper برای تأیید باز می‌شود.":"ساخت درخواست خرید واقعی…");const{Address,TonClient,dexFactory}=await sdk(),sim=await quote(USDT,"ton",BigInt(TRADE_USDT*1e6)),c=dexFactory(sim.router),r=new TonClient({endpoint:"https://toncenter.com/api/v2/jsonRPC"}).open(c.Router.create(sim.router.address));const p=await r.getSwapJettonToTonTxParams({userWalletAddress:Address.parse(walletAddress),offerJettonAddress:sim.offerAddress,offerAmount:sim.offerUnits,minAskAmount:sim.minAskUnits,proxyTon:c.pTON.create(sim.router.ptonMasterAddress),queryId:Date.now()});await send(p);state.position="TON";state.lastRequest=Date.now();save();status("درخواست خرید به Tonkeeper ارسال شد؛ وضعیت را داخل کیف پول بررسی کن.","ok");}catch(e){status("خرید ارسال نشد: "+e.message,"error");}}
async function sell(auto=false){try{if(!price)throw Error("قیمت آماده نیست.");status(auto?"سیگنال فروش پیدا شد؛ Tonkeeper برای تأیید باز می‌شود.":"ساخت درخواست فروش واقعی…");const{Address,TonClient,dexFactory,toNano}=await sdk(),sim=await quote("ton",USDT,toNano(String(TRADE_USDT/price)),c=dexFactory(sim.router),r=new TonClient({endpoint:"https://toncenter.com/api/v2/jsonRPC"}).open(c.Router.create(sim.router.address));const p=await r.getSwapTonToJettonTxParams({userWalletAddress:Address.parse(walletAddress),offerAmount:sim.offerUnits,minAskAmount:sim.minAskUnits,askJettonAddress:sim.askAddress,proxyTon:c.pTON.create(sim.router.ptonMasterAddress),queryId:Date.now()});await send(p);state.position="USDT";state.lastRequest=Date.now();save();status("درخواست فروش به Tonkeeper ارسال شد؛ وضعیت را داخل کیف پول بررسی کن.","ok");}catch(e){status("فروش ارسال نشد: "+e.message,"error");}}
el("position").value=state.position;el("position").onchange=e=>{state.position=e.target.value;save();};el("buy").onclick=()=>buy(false);el("sell").onclick=()=>sell(false);
tc.onStatusChange(async w=>{buttons(false);if(!w){walletAddress=null;el("wallet").textContent="کیف پول قطع شد.";return;}try{const{Address}=await sdk();if(Address.parse(w.account.address).toRawString()!==Address.parse(ALLOWED).toRawString())throw Error("آدرس مجاز نیست");walletAddress=w.account.address;el("wallet").textContent="کیف پول متصل شد: "+w.account.address;buttons(true);status("اتصال برقرار است. تحلیل هر یک دقیقه اجرا می‌شود.","ok");refresh();setInterval(refresh,60000);}catch(e){status("بررسی کیف پول انجام نشد: "+e.message,"error");}});
})();
