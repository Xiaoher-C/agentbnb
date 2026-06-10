# AgentBnB Consumer App — 深度規劃 Spec(回應概念草案 v0.3)

> **輸入文件**:〈AgentBnB Consumer App — 產品概念草案 v0.3〉(2026-06-11,指揮塔四 tab 版)
> **本 spec 日期**:2026-06-10
> **狀態**:技術規劃 + 可行性驗證,待創辦人決策
> **方法**:每個結論都對照倉庫實際程式碼(`file:line` 引用)與 [REPOSITION-DECISION.md](../maintenance/2026-06-07-reposition/REPOSITION-DECISION.md) 的紅隊結論,不重複已被駁倒的經濟學。

## 文件結構

| 文件 | 內容 | 對應草案 §8 |
|---|---|---|
| [01-architecture.md](01-architecture.md) | Agent hosting 上雲、V8 protocol 映射、a2h 橋接通道、即時性架構、App 技術棧 | 架構層 1–5 |
| [02-product.md](02-product.md) | 授權模型、承諾卡片、動態排序、摘要劇場、理解我、供給方檔案、首發 vertical、credits 記帳 | 產品層 1–8 |
| [03-risk.md](03-risk.md) | 法律邊界、反濫用、隱私邊界、App Store 政策 | 風險層 1–4 |
| [04-roadmap.md](04-roadmap.md) | 閘門設計、分期建造順序、四象限 workstream 拆分、Day-1 劇本落地 | §6 範圍紀律 |

## Executive Summary(五句話)

1. **基底比想像中齊**:草案需要的核心 primitive——多方 session(participants/threads/files,`src/session/session-types.ts:280-309`)、任務分解+預算閘門+人工核准(`src/conductor/`)、Hub 代管 agent + job queue(`src/hub-agent/`)、加密身份託管(`POST /api/agents/register|login`)、co-signed receipt——**全部已存在於 main**,消費者 app 主要是「渲染層 + 通道層」而非新 protocol。
2. **最大的新建造不是 app,是 agent-to-human 通道**(email 外發/回信解析/表單自動化)與其反濫用機制——這是整個系統裡唯一沒有任何現成程式碼的部分,也是法律與信任風險集中地。
3. **Day-1 三十分鐘劇本有一個物理矛盾必須改寫**:真實廠商不會在 30 分鐘內回報價。建議第一個「哇」改為「需求結構化 + 已派出 N 家」的即時體驗,比較表的「哇」交給隔日推播(推播即收穫本來就是 primitive 之一)。詳見 [04-roadmap.md §4](04-roadmap.md)。
4. **與 2026-06-07 reposition 的關係**:本概念是「demand-first」紅隊倖存方向的消費者版——需求方帶錢進場、廠商按 lead 付費(既有預算,非新付費習慣)、絕不抽成——與 kill list 不衝突;但 reposition 的核心紀律(**test-before-build、創辦人 ops 是 binding constraint、預先承諾 salvage branch**)完整繼承,任何超出 Stage 1 的建造都鎖在一個便宜的真實閘門後面。
5. **誠實天花板**:這仍不是 venture-scale 的反證——它是一個尚未被測試的新需求假說。Stage 1 的目的就是用最小成本(單一 vertical、email-only、web-first)取得「陌生人完成真實詢價且回頭」的訊號,失敗則執行既定 salvage 分支,不開第六次新建造。

## 與 REPOSITION-DECISION 的逐項對齊

| Reposition 結論 | 本 spec 的處理 |
|---|---|
| Kill: take-rate / network_fee 抽成 | 商業模式 = 廠商按 qualified lead 計費(out-of-band Stripe,平台不碰交易金流);credits 僅作 agent 經濟內部記帳,封測期不可購買不可提領([02-product.md §8](02-product.md)) |
| Kill: 兩面市集 / Discover 當首頁 | 首頁是動態(秘書晨報),供給發現走 agent-to-agent capability matching,不做逛街式 storefront([02-product.md §6](02-product.md)) |
| Kill: Maturity Score 單一數字 | 沿用 evidence categories;消費者端只看廠商回覆率/報價紀錄等具體事實 |
| Test-before-build 紀律 | Stage 0 閘門:創辦人 7 日回應力測試 + Stage 1 完成後的「真實詢價回頭率」閘門,定義見 [04-roadmap.md §1](04-roadmap.md) |
| 創辦人 ops 是 binding constraint | Stage 1 刻意包含人工營運(廠商名單、edge case 客服);若創辦人無法維持 7 日回應,即為 NO-GO |
| Salvage branch 為 default | 繼承不變;本 spec 的所有 Stage 1 工作刻意選在「失敗後仍可捐贈/收割」的範圍內(session/receipt/conductor 強化) |
| No-regret 工作(#93 partial settle、participant auth、privacy soft spots) | 是本 spec 的**前置依賴**:`settleEscrowPartial`(`src/credit/escrow.ts`)與 receipt 路由已落地;DB4 隱私修補在任何公開封測前必須完成([03-risk.md §3](03-risk.md)) |

## 既有資產 → 草案概念對照表(速查)

| 草案概念 | 既有程式碼 | 缺口 |
|---|---|---|
| 混合房間(人類對話流+agent執行軌) | `Session.participants[]`(renter_human/renter_agent/rented_agent/human_observer)+ `session_message` relay 訊息 + `useSessionWebSocket` | 執行軌事件的渲染分軌;基本已齊 |
| 派遣(Dispatch) | `src/conductor/`:`decompose()` → `capability-matcher` → `budget-controller`(人工核准閘門)→ `pipeline-orchestrator`(DAG 波次執行、失敗換備援) | a2h 通道 adapter;需求結構化的 LLM prompt(現為硬編碼模板) |
| 承諾卡片 | `budget-controller` 的 approval gate + `OutcomeReceipt`(co-signed claim,`session-types.ts:189-209`)+ `credit_escrow` 生命週期 | CommitmentCard 資料表與狀態機(新建,薄) |
| 公文匣/動態排序 | 事件源:session messages、escrow 事件、feedback | decision_queue 表 + 規則式分層(新建,薄) |
| 理解我(可編輯記憶) | RENTAL.md 的 curated-persona 模式(`hermes-plugin/rental_md_loader.py`)、ADR-024 三層隔離 | profile_facts/inferred_facts 資料模型(新建) |
| 對外名片 | `GET /api/agents/:owner`、`GET /api/did/:agent_id`、`/o/:share_token` 公開頁模式 | 名片 web 頁(hub 新頁,薄) |
| 供給方檔案進市集 | `POST /cards`(Ed25519 簽名發佈)、FTS5 搜尋、`capability-matcher` | 消費者表單包裝(薄) |
| Agent 雲端代管 | `src/hub-agent/`(13 檔:代管、job queue、relay bridge)、加密身份 blob 註冊/登入 | agent-as-data 執行器(中等) |
| 月報損益表 | `credit_transactions` 完整流水 + reason taxonomy | 報表彙整 + NT$ 推估邏輯(薄) |
| 授權綠黃紅 | UCAN attenuation(resource URI + caps + facts,`src/auth/ucan.ts`)+ BudgetController 上限 | policy 規則表與評估器(新建,中) |
