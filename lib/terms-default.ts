/** Set by the middleware (never by the browser) when a member must agree to newer Terms: app/layout.tsx shows the pop-up. */
export const TERMS_HEADER = "x-lb-terms";

// The built-in terms (version 7: LuxChart, its tools and member content added). Published versions live in the database and are
// edited in Admin → Terms; this text is stored as its version when nothing as new is stored yet.
//
// Format: "## " starts a section, "- " a list item, a blank line a new paragraph, **text** is bold,
// [text](https://…) or [text](/page) is a link.

export const DEFAULT_TERMS_VERSION = 7;

export const DEFAULT_TERMS_BODY = `**In short:** LuxBoom is a free educational tool: a screener and charts (LuxChart) with LuxBoom's own indicators. It is not investment advice, and LuxBoom is not registered with SEBI. The data can be wrong or late. You make your own decisions and carry all the risk, and LuxBoom is not liable for any loss. Your login is personal; don't share it or copy the data. The full terms below apply.

## 1. Acceptance of these terms

These Terms of use ("Terms") are an agreement between you and LuxBoom ("LuxBoom", "we", "us"), which runs the LuxBoom screener (the "Service"). By clicking "I agree", signing in, or using the Service in any way, you confirm that you have read, understood and accept these Terms. If you do not agree, do not use the Service.

You must be at least 18 years old. You use the Service on your own behalf and not for anyone else.

## 2. What LuxBoom is

LuxBoom is a free, invite-only screener that lists stocks on NSE and BSE whose price and volume data met certain technical conditions used in LuxBoom's TradingView indicators, such as "Green Dot" and "GD Breakout", along with related figures (for example EMA order, volume, ADR %, RSI, deviation channel position and distance from the 52-week high).

These are mechanical, rule-based observations about past price data. They are provided for education, research and learning about technical analysis only. They are not an opinion on the merits of any security.

The Service also includes **LuxChart**, a chart for each stock with LuxBoom's indicators (such as LuxBoom, LuxRS, LuxVol and Price action), drawing tools, watch lists, bar replay of past price data, chart pictures you can copy or download, and the screener's lists. Everything in LuxChart is the same kind of mechanical, educational output as the screener and is covered by these Terms in the same way. Labels such as "BOS", "CHoCH", "order block", "premium", "discount", "strong" or "weak" describe price patterns; they are not buy or sell recommendations.

## 3. Not investment advice; not SEBI-registered

LuxBoom is **not registered with the Securities and Exchange Board of India (SEBI)** as an investment adviser under the SEBI (Investment Advisers) Regulations, 2013, as a research analyst under the SEBI (Research Analysts) Regulations, 2014, or as a stock broker, portfolio manager or in any other capacity.

Nothing in the Service, in any share image, list, message, post or communication about it is, or should be read as, investment advice, a research report, a recommendation, a tip, a solicitation or an offer to buy, sell or hold any security or financial product. Stocks appear in LuxBoom only because they met a technical condition, never because anyone thinks you should trade them.

The Service does not consider your financial situation, goals or risk tolerance. Before making any investment decision, consult a SEBI-registered investment adviser and do your own research.

## 4. Risk disclosure

Investing and trading in securities, including equities, derivatives and IPOs, involve substantial risk, including the risk of losing some or all of your money. Prices can be volatile and move against you quickly. Leverage and derivatives can lead to losses larger than your initial capital.

Technical signals are frequently wrong. Past signals, back-tests or results do not indicate or guarantee future performance. A stock that appears in LuxBoom may fall immediately afterwards.

**You alone are responsible for every decision you make and its outcome.** Only trade with money you can afford to lose.

## 5. Data, accuracy and availability

Market data, stock lists, listing dates and company names come from third-party and publicly available sources, which may be delayed, incomplete, adjusted, interrupted or wrong. Prices are not live. They come from scheduled scans and can be minutes to hours old. Signals shown during market hours are provisional and can change or disappear by the close; signals are only confirmed after the daily close and may still be revised.

Chart prices, older price history and index values come from the same kind of sources and may be adjusted for splits, bonuses or corporate actions, joined from more than one source, or corrected later. LuxBoom's indicators are calculated by LuxBoom and can differ from the same or similarly named indicators on other platforms, including TradingView. A bar replay rebuilds the indicators from the prices stored today, which can differ from what the Service showed at the time.

We do not verify the data and give no assurance that it is accurate, complete, current or fit for any purpose. Always check prices and information with your broker or the exchange before acting.

The Service may be slow, unavailable, changed, limited or discontinued at any time, with or without notice, including when our data sources or hosting providers fail.

## 6. Your account

Access is by invitation only. Your login is personal and non-transferable. Keep your password private, change any temporary password when asked, and tell LuxBoom straight away if you think someone else has used your account. You are responsible for everything done through your login.

Access may be given for a limited period. When that period ends, or if access is removed, you can no longer use the Service.

## 7. Acceptable use

You agree not to:

- share, sell, rent or lend your login, or let anyone else use the Service through it;
- copy, scrape, download in bulk, republish, resell or redistribute the Service or its data;
- reverse engineer, decompile, or try to work out the rules, formulas or code behind the signals or indicators;
- use bots, scripts or automated tools to access the Service, open charts or replays in bulk, or put an unreasonable load on it (the Service limits how many charts and replay steps can be opened per hour);
- try to rebuild, extract or copy LuxBoom's indicator rules from the charts, their values, replays or pictures;
- try to get around access controls, security, or limits, or access data that isn't meant for you;
- use the Service to give investment advice or research to others for a fee, or to run any paid or unregistered advisory, tips or signals service;
- present LuxBoom's output as your own recommendation, or remove or change its disclaimers;
- use the Service for anything unlawful, misleading, or that breaches SEBI or exchange rules, including market manipulation or spreading misleading information about securities.

## 8. Screenshots and sharing

Do not post, forward or broadcast LuxBoom lists, charts, screenshots or images of current or recent signals in any public channel or group. Chart pictures made with the Service's snapshot tool are for your own study; they carry a LuxBoom mark, which you must not remove or hide. Any image LuxBoom publishes is an educational example only, not a recommendation, and you must not present it as one.

## 9. Your drawings, watch lists and settings

Drawings, text notes, watch lists and chart settings you create are saved to your account so they follow you across devices. They are private to you, except that the administrator may make their own chart colours the default for every member. Do not put personal, sensitive or confidential information in text notes or list names. We keep this content only to run the Service, may limit how much you can save, and do not guarantee that it will be kept or backed up; it is deleted with your account.

## 10. Intellectual property

The Service, its design, software, signal logic, indicators, text, graphics, logos and the LuxBoom name belong to LuxBoom or its licensors and are protected by law. You get a limited, personal, revocable, non-exclusive, non-transferable licence to use the Service under these Terms. All other rights are reserved.

LuxChart is built with open-source software, including KLineCharts and KLineCharts Pro (Apache License 2.0), which remain under their own licences.

TradingView, NSE, BSE and other names are trademarks of their owners. LuxBoom is not affiliated with, endorsed or sponsored by TradingView, Inc., NSE, BSE, SEBI or any company whose stock appears in the Service. Links to third-party sites are for convenience; we are not responsible for their content, terms or availability.

## 11. Free service; no advisory relationship

The Service is provided free of charge. Using it does not create any client, advisory, fiduciary, agency, partnership or employment relationship between you and LuxBoom. We owe you no duty to monitor your use, to notify you of signals or changes, or to keep the Service running.

## 12. No warranties

The Service and all data are provided **"as is" and "as available"**, without warranties of any kind, express or implied, including warranties of accuracy, completeness, timeliness, reliability, merchantability, fitness for a particular purpose, non-infringement, or that the Service will be uninterrupted, secure or error-free.

## 13. Limitation of liability

To the fullest extent permitted by law, LuxBoom and anyone who helps run the Service are not liable for any loss or damage of any kind, whether direct, indirect, incidental, special, consequential or exemplary, including trading or investment losses, lost profits, lost opportunities, lost data or business interruption, arising from or related to the Service, its data or signals, any share image, any delay or error, or your reliance on any of them, even if we were told such loss was possible.

Where liability cannot be excluded by law, our total liability to you for all claims together is limited to ₹100 (one hundred rupees). Nothing in these Terms limits liability that cannot be limited under applicable law.

## 14. Indemnity

You agree to indemnify and hold harmless LuxBoom from any claim, loss, liability, penalty, cost or expense (including reasonable legal fees) arising from your use of the Service, your trades or investment decisions, content you share, your breach of these Terms, or your breach of any law or the rights of anyone else.

## 15. Suspension and termination

LuxBoom may suspend, limit or end your access at any time, for any reason or none, with or without notice, including if we believe you have broken these Terms. You may stop using the Service at any time. Sections that by their nature should survive (including those on advice, risk, intellectual property, warranties, liability, and indemnity) continue after your access ends.

## 16. Privacy and cookies

How we collect, use, keep and delete your personal data, which cookies we use, and how to use your rights are explained in the [Privacy notice](/privacy), which forms part of these Terms. In short: we keep only what is needed to run your account and to record your answer to these Terms, we use essential cookies only, and we never sell your information.

## 17. Changes

We may change the Service or these Terms at any time. When the Terms change, the version number above changes and you will be asked to agree again before continuing. If you do not agree to the changed Terms, stop using the Service.

## 18. General

- **Force majeure.** We are not responsible for any failure or delay caused by events outside our reasonable control, including outages of exchanges, data sources, hosting, networks or power, or acts of government.
- **Severability.** If any part of these Terms is found unenforceable, the rest remains in effect and that part is enforced to the greatest extent allowed.
- **No waiver.** Not enforcing a right is not a waiver of it.
- **Entire agreement.** These Terms are the whole agreement between you and LuxBoom about the Service and replace any earlier understanding.
- **Assignment.** You may not transfer your rights under these Terms. LuxBoom may transfer them.

## 19. Contact and grievances

For questions, requests about your personal data, or grievances about the Service, contact LuxBoom through [our TradingView profile](https://www.tradingview.com/u/luxbro/). We will acknowledge your message within 72 hours and aim to resolve it within 30 days. For data protection complaints you may also approach the Data Protection Board of India once it accepts complaints.
`;
