const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Omid-Key",
  "Content-Type": "application/json; charset=utf-8"
};
const json = (obj, status=200) => new Response(JSON.stringify(obj), {status, headers:cors});
async function telegram(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body||{})
  });
  const d = await r.json();
  if (!r.ok || !d.ok) throw new Error(d.description || "Telegram API error");
  return d.result;
}
export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null,{headers:cors});
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") return json({ok:true,service:"Omid AI Telegram notifier"});
    if (request.headers.get("X-Omid-Key") !== env.OMID_NOTIFY_KEY) return json({ok:false,error:"Unauthorized"},401);
    try {
      if (url.pathname === "/telegram/updates" && request.method === "GET") {
        const updates = await telegram(env,"getUpdates",{limit:20,allowed_updates:["message"]});
        const chats = updates.map(u=>u.message?.chat).filter(Boolean).map(c=>({id:c.id,type:c.type,first_name:c.first_name,username:c.username}));
        return json({ok:true,chats});
      }
      if (url.pathname === "/notify" && request.method === "POST") {
        const body = await request.json();
        const title = String(body.title || "Omid AI").slice(0,120);
        const message = String(body.message || "").slice(0,3000);
        if (!message.trim()) return json({ok:false,error:"Message is required"},400);
        if (!env.TELEGRAM_CHAT_ID) return json({ok:false,error:"TELEGRAM_CHAT_ID is not configured"},500);
        await telegram(env,"sendMessage",{chat_id:env.TELEGRAM_CHAT_ID,text:`${title}\n\n${message}`,disable_web_page_preview:true});
        return json({ok:true,sent:true});
      }
      if (url.pathname === "/test" && request.method === "POST") {
        if (!env.TELEGRAM_CHAT_ID) return json({ok:false,error:"TELEGRAM_CHAT_ID is not configured"},500);
        await telegram(env,"sendMessage",{chat_id:env.TELEGRAM_CHAT_ID,text:"✅ Omid AI: Telegram-anslutningen fungerar!"});
        return json({ok:true,sent:true});
      }
      return json({ok:false,error:"Not found"},404);
    } catch (e) { return json({ok:false,error:e.message||"Server error"},500); }
  }
};