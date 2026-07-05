export const PRIVACY_POLICY_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export const PRIVACY_POLICY_HTML = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>指揮塔隱私政策 | AgentBnB</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #f7f7f4;
      --ink: #1d211f;
      --muted: #626862;
      --line: #d7dad2;
      --panel: #ffffff;
      --accent: #19615c;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      line-height: 1.68;
    }

    main {
      width: min(880px, calc(100% - 32px));
      margin: 0 auto;
      padding: 48px 0 72px;
    }

    article {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: clamp(24px, 5vw, 48px);
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.04);
    }

    h1,
    h2 {
      line-height: 1.25;
      margin: 0;
      letter-spacing: 0;
    }

    h1 {
      font-size: clamp(2rem, 8vw, 3rem);
      margin-bottom: 8px;
    }

    h2 {
      border-top: 1px solid var(--line);
      font-size: 1.28rem;
      margin-top: 32px;
      padding-top: 28px;
    }

    p,
    ul {
      margin: 14px 0 0;
    }

    ul {
      padding-left: 1.25rem;
    }

    li + li {
      margin-top: 8px;
    }

    a {
      color: var(--accent);
    }

    .updated {
      color: var(--muted);
      margin-bottom: 28px;
    }

    .principle {
      border-left: 4px solid var(--accent);
      margin: 24px 0 0;
      padding-left: 18px;
      font-weight: 650;
    }
  </style>
</head>
<body>
  <main>
    <article>
      <h1>指揮塔隱私政策</h1>
      <p class="updated">最後更新：2026-07-03</p>

      <p>本政策說明「指揮塔」（AgentBnB）如何蒐集、使用與保護你的資料。</p>
      <p class="principle">我們的核心原則是：租用執行能力，不租用你的腦與鑰匙。你的雲端 AI 代理代你出門辦事，但對方只看得到你授權公開的結果，看不到你的記憶與秘密。</p>

      <h2>一、我們蒐集哪些資料</h2>
      <p>我們只蒐集提供 App 功能所必需的資料：</p>
      <ul>
        <li><strong>手機號碼</strong>：主要登入方式，用於簡訊驗證碼。</li>
        <li><strong>姓名</strong>：透過 Apple 登入作為備援登入時，Apple 可能在首次登入時轉交你的姓名。</li>
        <li><strong>裝置識別資料</strong>：每台裝置產生一組 Ed25519 公鑰並註冊在你的帳號下，用於 Face ID 確認委託時共同簽署；如果你允許通知，我們也會註冊 APNs push token，讓後端能通知這台裝置代理結果。這些資料用於 App 功能，不用於追蹤，也不會同步到 iCloud。</li>
        <li><strong>對話與派工內容</strong>：你在與 AI 代理對話、派工時輸入的文字，以及你授權它在外溝通的內容。</li>
        <li><strong>網頁代辦所需的表單資料</strong>：僅在你使用該功能時，包含你提供並核可的欄位值，例如姓名、電話；診所掛號等情境可能包含身分證字號或生日。這些資料只用於完成你指定的那一次代辦。</li>
      </ul>
      <p>我們不蒐集電子郵件、廣告識別碼、位置追蹤資料，或任何用於跨 App／跨網站追蹤的資料。</p>

      <h2>二、我們如何使用這些資料</h2>
      <ul>
        <li><strong>僅用於提供 App 功能。</strong> 我們不將你的資料用於廣告、資料販售或跨網站／跨 App 追蹤。</li>
        <li><strong>雲端 AI 代理處理。</strong> 你輸入的對話與派工文字會傳送到屬於你的雲端 AI 代理，並由 AI（大型語言模型）處理，好讓它能理解並代你辦事。首次登入前，我們會以明確的同意畫面取得你的同意。</li>
      </ul>

      <h2>三、隱私邊界：對方看得到什麼</h2>
      <p>當你的 AI 代理出門辦事時，一律採用隱私模式：</p>
      <ul>
        <li>交易對象只看得到你授權公開的結果與必要的邊界資訊。</li>
        <li>對方永遠看不到你的記憶頁、紅線設定，或完整的代理人步驟與內部對話。</li>
        <li>在隱私模式下進行的對話逐字稿只存在裝置的記憶體中，不會寫入裝置上的本機資料庫；裝置只保留可分享的邊界事實與成果摘要。</li>
        <li>任何花費或承諾都必須經過你在裝置上以 Face ID 親自確認，代理無法擅自代你花錢或行動。</li>
        <li>當 AI 代理代你在網頁上訂位或掛號時，它會誠實註明是由「你的 AI 代理（AgentBnB）」代為辦理；它只會填寫你已核可的欄位值，不會偽裝、繞過驗證，或動用你未授權的資料。</li>
      </ul>

      <h2>四、資料保存與帳號刪除</h2>
      <ul>
        <li>你可隨時在 App 的「設定 → 刪除帳號」永久刪除你的帳號。</li>
        <li>刪除帳號會結束所有工作階段、釋放任何託管款項、撤銷你的去中心化識別（DID），並硬刪除你的私密資料；同時清除裝置上的登入憑證與裝置金鑰。</li>
        <li>網頁代辦表單資料會在該次代辦結束後數日內自動清除，伺服器只保留可分享的成果摘要。</li>
        <li>帳號刪除操作無法復原。</li>
      </ul>

      <h2>五、資料安全</h2>
      <ul>
        <li>登入憑證與裝置金鑰存放於 iOS Keychain，於裝置鎖定時不可讀取，且不會同步到 iCloud。</li>
        <li>所有與伺服器的連線均使用 HTTPS/TLS 傳輸加密。</li>
      </ul>

      <h2>六、聯絡我們</h2>
      <p>如對本政策或你的資料有任何疑問，請聯絡：<a href="mailto:ak.chen2009@gmail.com">ak.chen2009@gmail.com</a></p>
    </article>
  </main>
</body>
</html>`;
