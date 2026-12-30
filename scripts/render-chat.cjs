// Offline renderer for public Swarm reports. Input is explicitly supplied by the coordinator.
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { parseArgs } = require("node:util");
const { dispatchInfo } = require("./board.cjs");

const isText = s => typeof s === "string" && s.trim().length > 0;
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function roster(list, field) {
  check(Array.isArray(list) && list.every(s => isText(s) && s === s.trim()), field + " must be a list of names");
  check(new Set(list).size === list.length, field + " has duplicates");
  return list;
}

function prepare(data) {
  check(isText(data.title), "Give the room a title");
  const members = roster(data.members, "members");
  const isolated = roster(data.isolated ?? [], "isolated");
  check(members.includes("主") && !members.some(id => isolated.includes(id)), "Check main and isolated members");
  check(Array.isArray(data.messages) && data.messages.length > 0, "No messages");
  const ids = new Set();
  const messages = data.messages.map(m => {
    const id = String(m.id ?? "");
    check(/^[0-9]{1,10}$/.test(id) && !ids.has(id), "Invalid or duplicate message #" + id);
    const reply = m.reply == null ? "" : String(m.reply);
    check(!reply || (reply !== id && /^[0-9]{1,10}$/.test(reply)), "Invalid reply #" + id);
    ids.add(id);
    const group = roster(m.members ?? members, "members of #" + id);
    check(group.includes("主") && group.includes(m.from) && !group.some(x => isolated.includes(x)), "Check sender or audience #" + id);
    const recipients = roster(m.to ?? group, "recipients of #" + id);
    check(recipients.every(who => group.includes(who)), "Unknown recipient #" + id);
    check(isText(m.text) && isText(m.role), "Missing public text or role #" + id);
    const round = m.round ?? data.round;
    check(Number.isSafeInteger(round) && round > 0, "Invalid round #" + id);
    const stage = m.stage ?? data.stage ?? "";
    const time = m.time ?? "";
    check(typeof stage === "string" && typeof time === "string", "Invalid stage/time #" + id);
    // Any participant can confirm reading. Older batches may include the sender.
    const status = {};
    const seen = new Set([m.from]);
    for (const field of ["known", "pending", "unsent", "failed"]) {
      const names = roster(m[field] ?? [], field);
      status[field] = field === "known" ? names.filter(who => who !== m.from) : names;
      for (const who of status[field]) {
        check((field==="known"?group:recipients).includes(who) && !seen.has(who), "Conflicting or unknown member " + who + " #" + id);
        seen.add(who);
      }
    }
    status.unknown = recipients.filter(who => !seen.has(who));
    const dispatch=m.dispatch==null?undefined:dispatchInfo(m.dispatch,m.from);
    return {id, reply, from:m.from, role:m.role, text:m.text, round, stage, time, members:recipients, ...status, dispatch};
  });
  return {title:data.title, demo:data.demo === true, members, isolated, messages};
}

function fragment(data) {
  const template = fs.readFileSync(path.join(__dirname, "../assets/chat.html"), "utf8");
  // Only the allowlisted fields survive. No user text is interpreted as HTML.
  const json = JSON.stringify(prepare(data)).replace(/[<>&]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  check(template.split("__SWARM_DATA__").length === 2, "Missing data slot");
  const result = template.replace("__SWARM_DATA__", () => json);
  check(Buffer.byteLength(result) < 1000000, "Split a long chat into smaller batches");
  return result;
}

function playwright() {
  for (const load of [require, createRequire(process.execPath)]) {
    try { return load("playwright"); }
    catch (error) { if (error.code !== "MODULE_NOT_FOUND") throw error; }
  }
  throw new Error("No local Playwright. Use the inline HTML or text fallback.");
}
async function screenshot(html) {
  const { chromium } = playwright();
  const candidates = [chromium.executablePath()];
  if (process.platform === "win32") {
    for (const dir of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean)) {
      candidates.push(path.join(dir,"Microsoft/Edge/Application/msedge.exe"), path.join(dir,"Google/Chrome/Application/chrome.exe"));
    }
  } else {
    candidates.push("/usr/bin/chromium","/usr/bin/google-chrome","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  }
  const executablePath = candidates.find(f => fs.existsSync(f));
  check(executablePath, "No local Chromium browser. Use the inline HTML or text fallback.");
  const browser = await chromium.launch({executablePath, headless:true, timeout:10000});
  try {
    const page = await browser.newPage({viewport:{width:680,height:760}, deviceScaleFactor:1.5, colorScheme:"light", offline:true});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.setContent(html);
    await page.addStyleTag({content:"body{margin:0} #swarm-room .room-head .room-info{display:none} #swarm-room .room-flow[role=list]{gap:12px}"});
    check(!errors.length && await page.locator("#swarm-room .msg").count(), errors.join(" | ") || "Empty chat");
    return await page.locator("#swarm-room").screenshot({omitBackground:true, timeout:8000});
  } finally {
    await browser.close();
  }
}

async function main() {
  const { values } = parseArgs({options:{input:{type:"string"}, output:{type:"string"}}});
  check(values.output && /\.(html|png)$/.test(values.output), "Use --output path.html or --output path.png and --input data.json or stdin");
  const data = JSON.parse(fs.readFileSync(values.input ?? 0, "utf8").replace(/^\uFEFF/, ""));
  const html = fragment(data);
  const content = values.output.endsWith(".png") ? await screenshot(html) : html;
  fs.writeFileSync(values.output,content,{flag:"wx"});
  console.log(path.resolve(values.output));
}
if(require.main===module) main().catch(error => {console.error(error.message); process.exitCode=1;});
module.exports = {prepare,fragment};
