# 04 — 建造順序、閘門與 Day-1 劇本落地

> 繼承 REPOSITION-DECISION 的紀律:test-before-build、創辦人 ops 是 binding constraint、salvage 是 default。任何 stage 的建造授權都來自上一個閘門的真實訊號,不來自熱情。

## 1. 閘門設計(消費者版的 WTP test)

### Gate 0 — 創辦人可行性(成本 ≈ 0,本週)

繼承 reposition §3 的 founder-falsifiability:**若創辦人無法承諾在封測期間維持 7 日內回應(用戶 edge case、廠商 opt-out、檢舉),即為 NO-GO**——這個產品的 Stage 1 刻意含人工營運(見 §2),沒有 ops 就沒有產品。同時:reposition §6 的四個創辦人決策中,1(回 warm leads)與 2(接受誠實天花板)的答案直接約束本案是否該動工。

### Gate 1 — 真實需求訊號(Stage 1 結束時,落地後 4–6 週)

可證偽 GO bar(對齊「金錢承諾才是訊號」的紅隊修正,但消費者端的等價物是**回頭與廠商拉力**):

- **GO** = 邀請制下,≥10 位**非創辦人圈**用戶完成真實搬家詢價,其中 ≥3 位在 14 天內發起第二次派遣(任何 vertical),**或** ≥1 家廠商主動詢問「怎麼自動回你們的詢價」(vendor agent 拉力)。
- **NO-GO** = 完成率低、無回頭、廠商視為垃圾信 → 執行 salvage:Stage 1 產出的 conductor 強化、commitment/receipt schema、a2h email adapter 都是可捐贈/可收割的 substrate,沉沒成本受控。

### Gate 2 — 真金白銀(公開上線前)

≥1 家廠商用真錢(Stripe,out-of-band)購買 lead 或訂閱 vendor 工具。這才解鎖「公開上線 + App Store 正式上架 + 第二 vertical」。

## 2. 分期建造

### Stage 0 — 前置(與 no-regret 工作重疊,~1 週)

1. participant-auth 與 DB4 隱私修補完成度盤點(部分已在 PR #94–96 落地,逐項驗證)
2. `packages/shared-types` 抽出(Zod schemas 共享)
3. BFF 骨架(Fastify,掛在 registry 同進程,省一個部署單元)

### Stage 1 — 派遣最小完整迴圈(4–6 週,Gate 1 的測試載具)

**範圍鐵律:單 vertical(搬家)、單通道(email)、web app 優先(Expo 殼可後補)、邀請制。**

| 工作 | 內容 | 複用 |
|---|---|---|
| 派遣 pipeline | 自然語言 → 結構化需求(LLM 換掉 `task-decomposer` 硬編碼模板)→ 廠商名單(Stage 1 人工策展 50–100 家)→ email 外發 → 回信解析 → 比較表 | conductor 全鏈、session+threads 容器 |
| Email adapter | per-agent 回覆地址、inbound webhook、解析、suppression list、配額(03-risk §2 全套) | 新建(全案唯一大塊新造) |
| 公文匣 + 動態頁(簡版) | decision_queue + feed_events + 三層規則(02-product §3) | 事件源既有 |
| 承諾卡片 | schema + 狀態機 + 簽名(02-product §2);封測全紅/黃 | receipt 簽名模式、budget-controller 閘門 |
| 理解我(最小版) | ProfileFact CRUD + disclosure 三級 + 派遣揭露預覽 | RENTAL.md 模式 |
| 推播 | 報價到貨 push(web push 起步) | — |

**人工營運是規格的一部分**:廠商名單策展、首批回信解析抽查、opt-out 處理——Stage 1 同時在測「創辦人 ops 能否撐住一個真實服務」(Gate 0 的延續)。

### Stage 2 — 病毒迴圈(Gate 1 GO 後,2–3 週)

- 名片 web 頁(`/a/:handle`,hub 新頁)+ 入向留言 → 動態頁事件(Day-1 第二個哇)
- Expo app 正式化(TestFlight)、原生 push
- 摘要劇場 caption pipeline(02-product §4)

### Stage 3 — 雙邊身份 + 混合房間(Gate 1 訊號決定優先序)

- 供給方檔案 → card 發佈表單 → a2a 媒合入向(02-product §6)
- 混合房間 UI(SessionRoom 改造 + 雙軌渲染)
- 月報損益表
- 第二 vertical(租屋,與房地.ai 匯流)

### 明確不建造(本輪)

電話/語音通道、真實金流、LINE 出向自動化、Postgres 遷移、per-user container、任何形式的 credits 購買、公開 marketplace 首頁。

## 3. 四象限 → Workstream 拆分(多 worktree 開發法)

| Workstream | 象限 | 範圍 | 主要目錄 |
|---|---|---|---|
| W1 dispatch | agent↔agent + a2h | conductor 改造、email adapter、配額 | `src/conductor/`、新 `src/channels/` |
| W2 command-tower | 人↔自己的 agent | BFF、公文匣、動態頁、承諾卡片、理解我 | `bff/`、`app/` |
| W3 card+inbound | 人↔別人的 agent | 名片頁、入向訊息、disclosure 執行 | `hub/` |
| W4 substrate | 橫切 | auth 修補、shared-types、hub-agent 執行器 | `src/` |

W4 先行一週,W1/W2 平行,W3 在 Gate 1 前不動工(病毒迴圈在沒有核心價值前是噪音)。

## 4. Day-1 三十分鐘劇本——落地修正

草案 §6.1 的劇本有一處與物理衝突:**步驟 4「公文匣出現比較表」**——搬家廠商回信是天級。修正版(改動最小、不造假):

1. 生成 agent(3 分)— 既有 register/login 流程 + 個性化(✅ 不變)
2. 理解我初始檔案 + 連第一個工具(✅ 不變;Stage 1 工具僅行事曆讀取)
3. 第一次派遣 — **第一個哇移到這裡**:用戶用兩句話描述搬家,agent 當場整理出完整結構化需求單(樓層/電梯/物品/日期/預算)+「已聯繫 7 家,預計 24–48h 回報」的派遣時間軸。「它真的聽懂而且出門了」是即時可體驗的
4. 等待中逛動態頁(看 agent 的外發紀錄逐家出現)— 摘要劇場的「已聯繫」節點即時可見
5. 名片分享給朋友(✅ 不變)
6. 朋友 web 留言 → 動態頁事件(**第二個哇**,零安裝,✅ 不變)
7. **隔日**:push「7 家中 5 家回報,比較表好了」→ 打開公文匣 → 第一次核准(**第三個哇,推播即收穫 primitive 的本體**)

「寬度做滿、深度只做劇本那層」的裁切結果就是 Stage 1 範圍表(§2)——劇本沒有的(混合房間、供給方、第二 vertical)全部不在 Stage 1。

## 5. 風險登記簿(top 5)

| # | 風險 | 緩解 |
|---|---|---|
| 1 | 創辦人 sprint-then-vanish(歷史 pattern,reposition §0) | Gate 0;Stage 1 含人工營運即壓力測試;salvage 預先承諾 |
| 2 | 廠商回信率太低,比較表空洞 | vertical 選擇已偏向 email 文化;Stage 1 人工策展名單只收有回信紀錄的廠商;<3 家回報的派遣誠實顯示而非灌水 |
| 3 | email 信譽崩(被標 spam) | 03-risk §2 全套 + 獨立子網域 + 封測量小天然安全 |
| 4 | 「需求假說本身錯了」(用戶其實不懶得問,或不信 agent 代問) | 這正是 Gate 1 要證偽的;Stage 1 成本上限 6 週 |
| 5 | 範圍蠕變(四象限的誘惑) | §2 的「明確不建造」清單 + 劇本裁切原則寫進本 spec,任何加項需重過 Gate 邏輯 |
