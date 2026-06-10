# 01 — 架構層規劃

> 回應草案 §8 架構層問題 1–5。所有「既有」聲明均對照 main(`b16bad0`)實際程式碼。

## 1. Agent Hosting 遷移:localhost → cloud consumer agents

### 1.1 核心決策:agent-as-data,不是 agent-as-process

今天的 agent 是長駐進程(OpenClaw / Mac mini),用 `AGENTBNB_DIR` 做 workspace 隔離(`src/cli/config.ts:126-131`:每個 agent 一個目錄,內含 config.json、Ed25519 keypair、私有 credit.db)。把這個模型直接搬上雲(每用戶一個常駐 container)在消費者規模下不成立——成本與 idle 浪費都錯。

**建議模型**:消費者 agent = **資料庫裡的一列,不是一個進程**。

```
ConsumerAgent = {
  agent_id (deriveAgentId 既有),
  encrypted_identity_blob (既有:POST /api/agents/register / login 已實作加密身份託管),
  profile_facts / inferred_facts (理解我,見 02-product §5),
  authorization_policy (綠黃紅規則表,見 02-product §1),
  presence (derived,見下)
}
```

執行 = **短生命週期 job**:派遣、回信解析、摘要生成都是 queue 上的 task,由共用 worker pool 拉取執行。`src/hub-agent/`(13 檔,代管 agent 管理 + job queue + relay bridge)就是這個模式的現成雛形,擴充它而非新寫。

- **Presence(「外出工作中/協商中」)是衍生狀態**,由該 agent 名下未完成 job/session 的狀態計算,不需要活進程。這讓「agent 狀態語言」primitive 幾乎免費。
- **隔離**:`AGENTBNB_DIR` 的目錄隔離經驗上雲後變成 **per-agent 邏輯隔離**——每個 job 執行時以 agent_id 為 scope 注入身份與記憶,worker 本身無狀態。私鑰沿用既有 encrypted blob 託管模式(server-custody,app 登入解封),不下放到手機。
- **長駐需求的例外**:接收 relay 訊息(別人聯繫你的 agent)不需要每 agent 一條 WS——registry 本身就是 relay(`src/relay/websocket-relay.ts`),Hub 代管的 agent 的 inbound 訊息直接落到 job queue,`register` 訊息本來就支援 `agents[]` 多 agent 註冊,一條服務連線代理全部代管 agent。

### 1.2 成本模型(數量級估算,封測規模)

- **運算**:worker pool 在數百用戶規模下 1–2 台 Fly machine 足夠(job 是 IO-bound:等 email 回信、等 LLM)。固定成本 ≈ 現有部署 + $20–50/mo。
- **LLM token 是主成本**:一次派遣 ≈ 需求結構化(1 次)+ N 家撰信(N 次,模板化後極短)+ N 次回信解析 + 1 次比較表彙整。用 Haiku 級模型估 30–80k tokens/派遣 ≈ **US$0.05–0.15/派遣**。摘要劇場 caption 批次生成另計(見 02-product §4,每節點數百 tokens)。封測 500 次派遣/月 ≈ <US$100/mo,不是瓶頸。
- **儲存**:SQLite(better-sqlite3, WAL)單寫者在封測規模(數百用戶、低寫入頻率)成立;**不要在 Stage 1 做 Postgres 遷移**。預留路徑:litestream 備份 → 用戶數破千或出現寫鎖競爭再遷移。這是刻意的 boring 選擇。

### 1.3 不做的事

- 不做 per-user container / microVM(成本與複雜度無正當性,租用別人 agent 的執行仍在 owner 機器,ADR-024 不變)。
- 不做自管 K8s;沿用 fly.io。

## 2. V8 Protocol → App 層映射

### 2.1 直接複用(零改動或僅加薄 wrapper)

| Protocol 面 | 程式碼 | App 層用途 |
|---|---|---|
| 身份註冊/登入 | `POST /api/agents/challenge|register|login`(加密 blob 託管) | 「生成你的 agent」3 分鐘流程的後端,已含 keypair 託管 |
| DID 解析 | `GET /api/did/:agent_id` | 對外名片的可驗證身份層 |
| Escrow | `holdEscrow` / `settleEscrowPartial` / `releaseEscrow`(`src/credit/escrow.ts`;partial settle 已落地,#93 修正) | agent 經濟側(credits 計價的 a2a 工作)的承諾履約 |
| Session + threads + files | `session-routes.ts` 全套 REST + relay `session_*` 訊息 | 混合房間容器;**一次派遣 = 一個 session,一家廠商 = 一條 thread**(thread completed = 報價到手) |
| Co-signed receipt | `POST /api/sessions/:id/receipt`(boundary-facts-only claim + Ed25519 簽名) | 承諾卡片的稽核鏈與月報證據 |
| Feedback/reputation | `POST /api/feedback`、`computeReputation()`(recency-decay 加權) | 廠商 agent 與供給方服務的評價 |
| Capability card 發佈/搜尋 | `POST /cards`(Ed25519 簽名)、`GET /cards`(FTS5) | 供給方檔案(「我們能提供的服務」)就是 card |
| Conductor | `decompose → match → budget-gate → orchestrate`(DAG 波次、失敗換備援 alternatives) | 派遣的執行引擎本體 |
| WS relay + hook | `/ws` + `useSessionWebSocket`(重連 backoff、participants、mode 切換) | 混合房間即時層,直接複用 |

### 2.2 需要 consumer-grade 包裝層(BFF)

手機 app 不直接打 protocol API。新增一層 **BFF(backend-for-frontend)**,職責:

1. **用戶認證 ↔ agent 身份的橋**:用戶用 OAuth/passkey 登入,BFF 持有解封後的 agent key,代簽 Ed25519(protocol 的 X-Agent-* header 與 receipt 簽名)。手機端永遠不碰原始私鑰。
2. **聚合 read model**:動態頁/公文匣是跨 session、escrow、feedback、commitment 的事件聚合(見 02-product §3),不該讓 app 打 6 個 endpoint 自己拼。
3. **單位轉譯**:protocol 說 credits/escrow/DID,app 說 NT$ 估值/承諾/名片。`direct/proxy` 等內部詞彙在 BFF 之下終結(草案的 human copy 原則)。

### 2.3 必須先修才能複用(繼承 reposition DB4)

- session-routes 的 participant-auth(6 個零認證 endpoint)——**封測前必須完成**,消費者場景下這些洞直接變成冒充與刷評。
- `/o/:share_token` 去識別化 spec(raw DID 與 thread title 目前公開)。
- `session.failed` 的 `last_messages` 洩漏點(`session-manager.ts:350-355`)。

## 3. Agent-to-Human 橋:通道選型

> 這是全案唯一沒有任何現成程式碼的子系統,也是風險集中地(對應 03-risk §2)。

### 3.1 通道評估

| 通道 | 自動化可行性 | 合規/ToS | 結論 |
|---|---|---|---|
| **Email** | 高:transactional provider(SES/Postmark)外發 + inbound webhook 收回信 + LLM 解析 | B2B 詢價信寄到公開商業信箱屬正當商業聯繫;需身份揭露 + 退訂 + SPF/DKIM | **Stage 1 唯一通道** |
| **官網表單** | 中:Playwright 自動填寫;CAPTCHA 與版型碎片化是硬牆 | 灰區;大量自動提交易被視為濫用 | Stage 2,**僅 per-vertical 白名單表單模板**,失敗 fallback 給 email 或人工 |
| **LINE 官方帳號** | 以「用戶身份」自動對廠商 OA 發訊 = 帳號自動化,**違反 LINE ToS** | 不可行 | **不做**(出向)。LINE 只用於對「我們的用戶」推播(Messaging API 合規用途),以及未來廠商主動加我們的 OA 接收詢價(那是 vendor agent 產品線) |
| **電話/語音** | 技術可行(Twilio + realtime voice)但成本高 | 電銷規範、錄音告知義務、最高騷擾觀感風險 | **v2 以後**,封測不做 |

### 3.2 Email 通道設計要點

- **每 agent 一個可回覆地址**:`{agent_handle}@dispatch.agentbnb.dev`(subaddress 或 per-agent alias),回信由 inbound webhook 路由回對應 session/thread。回信解析 = LLM 抽取 `{報價金額, 條件, 有效期, 追問}` 成結構化事件——這個結構化事件正是摘要劇場的免費關鍵節點(02-product §4)。
- **固定身份揭露 footer**(不可移除):「此信由 AI 助理代 {用戶稱呼} 發出 … 不願再收到請點此」,opt-out 進全域 suppression list。
- **網域信譽是資產**:獨立發信子網域、bounce/complaint 率監控、超標自動降速。封測期全平台外發量天然小,正好養網域。

### 3.3 終局路徑不變

a2h 是橋:當單一廠商週收 30+ 結構化詢價,「給他一個自動報價 agent」的銷售對象自然出現——那時 vendor agent 走的就是既有 a2a 路徑(card 發佈 + relay session),協議端零新建造。

## 4. 即時性架構

**原則:只有混合房間需要真 realtime,其他一律 boring。**

| 場景 | 方案 | 理由 |
|---|---|---|
| 混合房間/工作室即時觀看 | 既有 WS relay(`/ws`)+ `useSessionWebSocket` | 已實作含重連、participants、settled 事件;人類訊息與 agent 執行軌都是 `session_message`(以 participants role + `metadata.kind` 分軌渲染),雙軌不需要新 protocol |
| 動態頁/公文匣更新 | REST 拉取 + pull-to-refresh;app 在前景時可選 SSE | 晨報式使用節奏,秒級即時無價值;少一條常駐連線省一類故障 |
| 收穫通知 | Push(FCM/APNs,經 Expo) | 「推播即收穫」primitive 的載體;deep link 直達公文匣對應卡片 |
| 摘要劇場 replay | 已持久化的 session messages + 結構化事件,純 REST 分頁 | 非即時資料 |

注意:rental session 的 ADR-024 隱私契約(`session_mode=true` 跳過 request_log)只約束**租用他人 agent**的對話;用戶**自己的派遣 session 是用戶自己的資料**,需要持久化才能 replay 與月報——兩者是不同 retention 政策,必須在 schema 上區分(派遣 session 不設 `session_mode`,另定義用戶可刪除權)。

## 5. App 技術棧

### 5.1 決策:Expo (React Native) + 名片/Outcome 走 web

| 選項 | 評估 |
|---|---|
| Native (Swift/Kotlin) | 單人 + 雙平台不成立 |
| Flutter | Dart 與現有 TS monorepo 零共享;Claude Code 在 TS 的自動化速度優勢放棄掉 |
| **Expo (RN)** ✅ | 與 protocol repo 共享 Zod schema/types(抽 `packages/shared-types`);EAS Update OTA 熱修符合封測快迭代;TestFlight/內測通道降低審核風險;push 原生 |
| PWA | iOS push 與安裝體驗仍二等;但保留為 App Store 被拒的 fallback(03-risk §4) |

### 5.2 關鍵設計:病毒迴圈不能依賴裝 app

**名片是 web 頁**(`agentbnb.dev/a/:handle`,hub 新頁,複用 `/o/:share_token` 的公開頁模式):朋友收到名片連結→瀏覽器直接留言給你的 agent→你的動態頁出現互動(Day-1 第二個哇)。對方零安裝。Hub(React 18 + Vite)已有整套元件與公開頁慣例,這頁是薄的。

### 5.3 Monorepo 佈局

```
agentbnb/
├── src/            # protocol(不動)
├── hub/            # web:名片頁、outcome 頁、廠商側未來入口
├── app/            # 新:Expo consumer app
├── bff/            # 新:consumer BFF(Fastify,與 registry 同部署或同進程掛載)
└── packages/
    └── shared-types/  # Zod schemas 抽出共享(session、card、commitment)
```

pnpm workspace 既有慣例不變;四象限拆 worktree 的開發法直接套用(04-roadmap §3)。
