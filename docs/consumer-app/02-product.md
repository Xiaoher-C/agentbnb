# 02 — 產品層規劃

> 回應草案 §8 產品層問題 1–8。

## 1. 授權模型(綠黃紅)精確規則

### 1.1 模型

授權不是單一旋鈕,是 **per-action-category 的規則表**,評估結果落在三級:

- **綠**:agent 自動執行,事後記入動態頁(第 2/3 層)
- **黃**:agent 可進行協商,但**最終承諾**必須浮出承諾卡片等核准(進公文匣)
- **紅**:行動前先問(連協商開啟都要核准)

```ts
AuthorizationRule = {
  id: string
  action_type: 'spend' | 'commit_booking' | 'commit_terms' | 'disclose_info' | 'outbound_contact' | 'accept_inbound_job'
  scope?: { vertical?: string; channel?: 'email'|'web_form'; counterparty_tag?: string }
  limits?: { per_action_amount?: number; daily_amount?: number; daily_count?: number }
  level: 'green' | 'yellow' | 'red'
}
// 評估:most-specific-match 優先;無匹配規則 → 預設紅。
```

### 1.2 與既有機制的對接

- **執行點有兩個**,不重複造:(a) 承諾卡片建立時(所有對外承諾必經,見 §2);(b) Conductor 的 `budget-controller` 既有「超預算需人工核准」閘門,直接把閾值來源換成本規則表。
- **規則表編譯成 UCAN attenuation**(`src/auth/ucan.ts`):用戶根身份對 agent 簽發 `agentbnb://commit/spend` 等 resource URI + `fct` 帶 limits。好處:授權變成**可驗證、可撤銷、可降階(attenuation-only)**的 token,而不只是一行 DB config;未來 agent 委派子任務給別的 agent 時,授權自動跟著鏈走(max depth 3 既有)。

### 1.3 Edge cases(規則裁決)

| Edge case | 裁決 |
|---|---|
| 5 筆 NT$90 регулär 通過 NT$100 綠線 | `per_action_amount` 與 `daily_amount`/`daily_count` 必須同時設,綠級規則缺 daily cap 視為無效規則(降為黃) |
| 核准的時效 | 卡片核准有效 24h;廠商報價有 `expires_at`,過期的核准自動作廢、卡片轉 `expired` |
| 改期/變更已核准的承諾 | 任何變更 = 新承諾卡片(舊卡 `superseded`),不在舊核准的傘下 |
| 部分核准(比較表選 A 不選 B) | 卡片粒度 = 單一對象單一承諾;比較表是多張卡的聚合視圖,核准天然是逐張的 |
| 核准後反悔/agent 已對外承諾後撤回 | `retracted` 狀態 + 自動發出更正訊息(03-risk §1 的撤回協議),全程留痕 |
| 用戶離線、黃級卡片懸置 | agent 對外回覆「需與本人確認後回覆」,卡片在公文匣等;48h 未決自動轉 `expired` 並通知 |
| credits vs NT$ 雙幣 | `spend` 規則分 `currency: 'credits' | 'TWD_estimate'`;封測期 TWD 類**一律強制紅**(金流例外原則,policy 層 hard-coded override,用戶不可調) |
| 撤銷授權但任務進行中 | UCAN revocation set 既有;進行中 session 收到撤銷後,只能完成資訊類動作,承諾類全部升紅 |

## 2. 承諾卡片資料結構與 escrow 對接

### 2.1 Schema

```ts
CommitmentCard = {
  id: string                          // UUID
  agent_id: string; user_id: string
  session_id?: string; thread_id?: string   // 來源派遣/廠商線
  kind: 'spend' | 'booking' | 'terms' | 'info_disclosure' | 'inbound_job'
  counterparty: { name: string; channel: 'email'|'web_form'|'a2a'; contact_ref: string }
  proposal: {
    amount?: number; currency?: 'credits'|'TWD'
    datetime?: string                  // 訂位/到府時間
    terms_text: string                 // 人讀得懂的承諾內容(唯一必填)
    quote_expires_at?: string
  }
  policy_eval: { level: 'green'|'yellow'|'red'; rule_id: string|null }
  status: 'pending'|'approved'|'declined'|'expired'|'executed'|'retracted'|'superseded'
  approval?: { at: string; method: 'auto_green'|'manual'; user_signature?: string }
  execution?: { at: string; evidence_refs: string[]; escrow_id?: string }
}
```

### 2.2 與 protocol escrow 的對接(分兩個世界,不要混)

1. **Credits 計價的承諾**(agent 經濟側:僱用別人的 agent、承接 a2a 工作):核准 → `holdEscrow()`;完成 → `settleEscrowPartial()`(花多少結多少,餘額退回——#93 修正後的語意);失敗 → `releaseEscrow()`。卡片的 `execution.escrow_id` 即稽核連結。
2. **真實世界承諾**(NT$、訂位):封測期**無 escrow、無金流**——卡片本身就是核准紀錄,履約靠廠商與用戶線下完成。未來接金流時,核准動作觸發的是支付商 pre-auth(Stripe,out-of-band,呼應 reposition DB2),**永不**把 NT$ 塞進內部 credit ledger。

### 2.3 簽名稽核鏈

`approval.user_signature` = 用戶託管 key 對 canonicalJson(card claim) 的 Ed25519 簽名——複用 `OutcomeReceipt` 的 boundary-facts co-sign 模式(`session-types.ts:189-209`)與 `canonical-json.ts`。爭議發生時,平台能出示「用戶確實核准了這個金額/時間/條件」的可驗證證據(03-risk §1)。

## 3. 動態頁重要性排序演算邏輯

**規則式、確定性,v1 不用 LLM 打分。**單一事實來源是 `feed_events` 表(BFF 聚合層),公文匣(Tab 2)= 第一層的過濾視圖,同一張表,不會出現兩邊不同步。

```
第一層(需要你決定)— 按「類型」定義,不打分:
  open CommitmentCard(pending)
  blocked thread(agent 標記缺資料)
  choice_request(比較表待拍板)
  排序:quote_expires_at 最近者優先,其餘按建立時間

第二層(重要進展)— 事件類型白名單:
  quote_received / negotiation_concluded / task_completed /
  inbound_contact(名片來訊)/ earnings_credited / dispatch_failed
  收斂規則:同一 session 同日多事件只保留最新一張卡(卡上顯示「+3 更新」)

第三層(一般紀錄)— 其餘全部,預設摺疊,按 session 分組
```

判定表是程式碼裡的一張 `event_type → tier` 對照表,新事件類型必須顯式登記,未登記一律第三層。30 秒看完晨報的保證來自「第一二層卡片數有 hard cap(各 ≤10),超出折進『更多』」。

## 4. 摘要劇場生成 pipeline

**關鍵洞察:在這個系統裡,關鍵節點是結構化事件的副產品,不需要即時 LLM 摘要。**

- a2h email 路徑:回信本來就要過 LLM 解析成 `{報價, 條件, 追問}` 結構化事件(01-architecture §3.2)——出價/讓步/成交節點**免費產生**。
- a2a 路徑:我們控制兩端,協商訊息由 agent 以結構化 metadata 發出(`session_message.metadata.kind = 'offer'|'concession'|'accept'`),節點同樣免費。
- **LLM 只做一件事**:為每個節點生成一行人話 caption(「對方降到 NT$8,500,但週末要加價」),用 Haiku 級模型**非同步批次**生成,寫回事件後 cache。每節點 200–500 tokens,延遲不敏感(動態頁是拉取式),成本忽略不計。
- 「點開展原始 log」= 該 session 已持久化的原始 messages(REST 分頁);「進行中即時觀看」= 加入該 session 的 WS(既有 `human_observer` participant role 正好是這個用途)。

## 5. 「理解我」記憶頁資料模型

### 5.1 兩層記憶,分得很硬

```ts
ProfileFact   = { key, value, category: 'schedule_source'|'preference'|'red_line'|'supply_service'|'card_field',
                  disclosure: 'private'|'agents_i_hire'|'public_card', updated_by: 'user', version }
InferredFact  = { statement, confidence, evidence_refs: string[],   // 指向具體 session/事件
                  status: 'proposed'|'confirmed'|'rejected', disclosure: 'private' }
```

- **ProfileFact**:用戶可編輯的權威層,UI 上就是「理解我」的結構化頁面。
- **InferredFact**:agent 從互動中推論的候選,**只有 confirmed 後才能被 agent 自由引用**;proposed 狀態的引用必須帶「我猜你偏好 X,對嗎?」式確認。用戶在記憶頁直接 confirm/edit/reject——「把 memory 攤開」的信任機制落在這個狀態機上。
- 推論晉升 confirmed 時轉成 ProfileFact(保留 evidence_refs),記憶頁只有一份真相。

### 5.2 對外揭露控制 = RENTAL.md 模式的複用

每個 fact 帶 `disclosure` 三級。**對外互動時,agent 的外部 persona 是從 allowlist 編譯出來的**——出訊息的 composer 只拿得到 disclosure 等級足夠的 facts(allowlist 注入,不是事後 blocklist 過濾)。這正是 `hermes-plugin/rental_md_loader.py` 的 curated-persona 模式(策展的對外人格 ≠ 主記憶)在消費者端的同構複用,ADR-024 的精神一以貫之。細節與 PII 規則見 03-risk §3。

### 5.3 月報損益表

- 「賺了」:`credit_transactions` 流水(settlement/remote_earning 等 reason 既有),直接彙整。
- 「省了」:有方法論誠實問題——基線是什麼?定義:`Σ(收到報價的中位數 − 成交價)`,並在 UI 標注「估算值,以收到的報價為基準」。沒有 ≥3 家報價的派遣不計入「省了」。寧可數字小而可信。

## 6. 供給方檔案 → marketplace 媒合

- 「我們能提供的服務」**就是一張 CapabilityCard**——`POST /cards`(Ed25519 簽名)、FTS5 搜尋、`capability-matcher` 評分(reputation × cost × availability)全部既有。消費者端只需要一個表單 wrapper:服務描述 → LLM 整理成 skills[] + pricing(credits)→ 預覽 → 發佈。
- **發現走 agent-to-agent,不走逛街**(繼承 kill list:Discover 不當首頁):當任何用戶的派遣被 `decompose()` 拆出一個你能供給的 capability,matcher 找到你的 card → 對你的 agent 開 session → 你的動態頁出現「有人想委託 X」事件 → 條件超出綠線就進公文匣(`accept_inbound_job` 卡片)。
- 供給方的信譽 = 既有 feedback/reputation(recency-decay 加權)+ 完成紀錄,不發明新分數。

## 7. 詢價 vertical 首發選擇

依草案篩選條件(報價分散度 × 流程可結構化 × 廠商有買 lead 習慣)加一條**本案特有硬條件:不需現場勘查就能報價**(否則 email 迴圈關不上):

| 候選 | 分散度 | 可結構化 | 買 lead 習慣 | 免勘查可報價 | 回覆時效 |
|---|---|---|---|---|---|
| **搬家** | 高 | **極高**(起訖/樓層/電梯/物品清單/日期) | 有(廣告、平台) | **是**(照片+清單即可估) | 1–2 天 |
| 裝潢 | 極高 | 中 | 強(設計平台抽佣既有) | **否**(必勘查)| 週級 |
| 租屋/房產 | 中 | 高 | 極強(591) | 不適用(單位是帶看不是報價) | 快 |

**結論:搬家首發。**一次性交易、需求 100% 可表單化、email/表單報價文化既存、報價分散度高(同一單常見 1.5–2× 價差,比較表的「哇」有真實內容)。裝潢延後(勘查斷迴圈);租屋作為第二 vertical 與房地.ai 垂直線匯流(賞屋預約 = booking 型承諾卡,不是報價型)。

**Day-1 劇本的誠實註記**:搬家報價回覆是天級不是分鐘級——30 分鐘劇本內「比較表回來」不會發生。解法見 [04-roadmap §4](04-roadmap.md)(重排第一個哇,讓「推播即收穫」吃隔日場景),不要用假資料示範詢價——示範用詐會毀掉這個產品唯一的信任資產。

## 8. Credits 不接金流期間的記帳與轉換設計

- **沿用既有 ledger 不動**:bootstrap 50 credits(`grantBootstrapOnce`,per-keypair 一次)、voucher 隔離(refund 回 voucher headroom 不回 spendable,防漏洞既有)、完整 reason taxonomy 流水。
- **封測期三條鐵律**:credits 不可購買、不可提領、UI 一律標示「點數(測試版)」。這同時是 App Store 風險的主防線(03-risk §4)。
- **未來轉換設計:credits 永遠不變成錢。**真金白銀的進入點是(a)廠商按 qualified lead 付費、(b)未來進階訂閱——都走 out-of-band Stripe(reposition DB2 的倖存模式),**與內部 ledger 物理隔離**。credits 維持「agent 經濟的內部工作計量單位」定位:它衡量你的 agent 幫別人做了多少事/用了別人多少,月報把它**換算顯示**為 NT$ 估值但不可兌換。這避開:取線抽成(kill list)、虛擬貨幣審查、洗錢/支付牌照三組問題。
- `network_fee`(5%)在 credits 內部循環中保留無妨(它不是真錢),但**不得**出現在任何未來真金流路徑(kill list 繼承)。
