import { TERMS_UPDATED, TERMS_VERSION } from "@/lib/terms";

// The full Terms of use, shared by the /terms page and the first-sign-in agreement pop-up.
// Bump TERMS_VERSION (and TERMS_UPDATED) in lib/terms.ts whenever these change, so everyone is
// asked to agree again.

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: "acceptance",
    title: "Acceptance of these terms",
    body: (
      <>
        <p>
          These Terms of use (&ldquo;Terms&rdquo;) are an agreement between you and LuxBro (&ldquo;LuxBro&rdquo;, &ldquo;we&rdquo;,
          &ldquo;us&rdquo;), who runs LuxBoom (the &ldquo;Service&rdquo;). By clicking &ldquo;I agree&rdquo;, signing in, or using the
          Service in any way, you confirm that you have read, understood and accept these Terms. If you do not agree, do not use the
          Service.
        </p>
        <p>
          You must be at least 18 years old and legally able to enter into a binding contract. You use the Service on your own behalf
          and not for anyone else.
        </p>
      </>
    ),
  },
  {
    id: "service",
    title: "What LuxBoom is",
    body: (
      <>
        <p>
          LuxBoom is a free, invite-only screener that lists stocks on NSE and BSE whose price and volume data met certain technical
          conditions used in LuxBro&apos;s TradingView indicators, such as &ldquo;Green Dot&rdquo; and &ldquo;GD Breakout&rdquo;, along
          with related figures (for example EMA order, volume, ADR %, RSI, deviation channel position and distance from the 52-week
          high).
        </p>
        <p>
          These are mechanical, rule-based observations about past price data. They are provided for education, research and
          learning about technical analysis only. They are not an opinion on the merits of any security.
        </p>
      </>
    ),
  },
  {
    id: "no-advice",
    title: "Not investment advice; not SEBI-registered",
    body: (
      <>
        <p>
          LuxBro and LuxBoom are <strong>not registered with the Securities and Exchange Board of India (SEBI)</strong> as an
          investment adviser under the SEBI (Investment Advisers) Regulations, 2013, as a research analyst under the SEBI (Research
          Analysts) Regulations, 2014, or as a stock broker, portfolio manager or in any other capacity.
        </p>
        <p>
          Nothing in the Service, in any share image, list, message, post or communication about it is, or should be read as,
          investment advice, a research report, a recommendation, a tip, a solicitation or an offer to buy, sell or hold any security
          or financial product. Stocks appear in LuxBoom only because they met a technical condition, never because anyone thinks
          you should trade them.
        </p>
        <p>
          The Service does not consider your financial situation, goals or risk tolerance. Before making any investment decision,
          consult a SEBI-registered investment adviser and do your own research.
        </p>
      </>
    ),
  },
  {
    id: "risk",
    title: "Risk disclosure",
    body: (
      <>
        <p>
          Investing and trading in securities, including equities, derivatives and IPOs, involve substantial risk, including the risk
          of losing some or all of your money. Prices can be volatile and move against you quickly. Leverage and derivatives can lead
          to losses larger than your initial capital.
        </p>
        <p>
          Technical signals are frequently wrong. Past signals, back-tests or results do not indicate or guarantee future
          performance. A stock that appears in LuxBoom may fall immediately afterwards.
        </p>
        <p>
          <strong>You alone are responsible for every decision you make and its outcome.</strong> Only trade with money you can
          afford to lose.
        </p>
      </>
    ),
  },
  {
    id: "data",
    title: "Data, accuracy and availability",
    body: (
      <>
        <p>
          Market data, stock lists, listing dates and company names come from third-party and publicly available sources, which may
          be delayed, incomplete, adjusted, interrupted or wrong. Signals shown during market hours are provisional and can change or
          disappear by the close; signals are only confirmed after the daily close and may still be revised.
        </p>
        <p>
          We do not verify the data and give no assurance that it is accurate, complete, current or fit for any purpose. Always check
          prices and information with your broker or the exchange before acting.
        </p>
        <p>
          The Service may be slow, unavailable, changed, limited or discontinued at any time, with or without notice, including when
          our data sources or hosting providers fail.
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "Your account",
    body: (
      <>
        <p>
          Access is by invitation only. Your login is personal and non-transferable. Keep your password private, change any
          temporary password when asked, and tell LuxBro straight away if you think someone else has used your account. You are
          responsible for everything done through your login.
        </p>
        <p>
          Access may be given for a limited period. When that period ends, or if access is removed, you can no longer use the
          Service.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>share, sell, rent or lend your login, or let anyone else use the Service through it;</li>
          <li>copy, scrape, download in bulk, republish, resell or redistribute the Service or its data, other than the share images described below;</li>
          <li>reverse engineer, decompile, or try to work out the rules, formulas or code behind the signals or indicators;</li>
          <li>use bots, scripts or automated tools to access the Service, or put an unreasonable load on it;</li>
          <li>try to get around access controls, security, or limits, or access data that isn&apos;t meant for you;</li>
          <li>use the Service to give investment advice or research to others for a fee, or to run any paid or unregistered advisory, tips or signals service;</li>
          <li>present LuxBoom&apos;s output as your own recommendation, or remove or change its disclaimers;</li>
          <li>use the Service for anything unlawful, misleading, or that breaches SEBI or exchange rules, including market manipulation or spreading misleading information about securities.</li>
        </ul>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Share images",
    body: (
      <p>
        Where the Service lets you create a share image, you may share it for non-commercial, educational purposes only, unchanged and
        with its disclaimer visible. You are responsible for where and how you share it. Sharing an image does not make it a
        recommendation by LuxBro, and you must not describe it as one.
      </p>
    ),
  },
  {
    id: "ip",
    title: "Intellectual property",
    body: (
      <>
        <p>
          The Service, its design, software, signal logic, indicators, text, graphics, logos and the LuxBoom and LuxBro names belong
          to LuxBro or its licensors and are protected by law. You get a limited, personal, revocable, non-exclusive,
          non-transferable licence to use the Service under these Terms. All other rights are reserved.
        </p>
        <p>
          TradingView, NSE, BSE and other names are trademarks of their owners. LuxBoom is not affiliated with, endorsed or sponsored
          by TradingView, NSE, BSE, SEBI or any company whose stock appears in the Service. Links to third-party sites are for
          convenience; we are not responsible for their content, terms or availability.
        </p>
      </>
    ),
  },
  {
    id: "no-relationship",
    title: "Free service; no advisory relationship",
    body: (
      <p>
        The Service is provided free of charge. Using it does not create any client, advisory, fiduciary, agency, partnership or
        employment relationship between you and LuxBro. We owe you no duty to monitor your use, to notify you of signals or changes,
        or to keep the Service running.
      </p>
    ),
  },
  {
    id: "warranties",
    title: "No warranties",
    body: (
      <p>
        The Service and all data are provided <strong>&ldquo;as is&rdquo; and &ldquo;as available&rdquo;</strong>, without warranties of
        any kind, express or implied, including warranties of accuracy, completeness, timeliness, reliability, merchantability,
        fitness for a particular purpose, non-infringement, or that the Service will be uninterrupted, secure or error-free.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Limitation of liability",
    body: (
      <>
        <p>
          To the fullest extent permitted by law, LuxBro and anyone who helps run the Service are not liable for any loss or damage of
          any kind, whether direct, indirect, incidental, special, consequential or exemplary, including trading or investment losses,
          lost profits, lost opportunities, lost data or business interruption, arising from or related to the Service, its data or
          signals, any share image, any delay or error, or your reliance on any of them, even if we were told such loss was possible.
        </p>
        <p>
          Where liability cannot be excluded by law, our total liability to you for all claims together is limited to ₹100 (one
          hundred rupees). Nothing in these Terms limits liability that cannot be limited under applicable law.
        </p>
      </>
    ),
  },
  {
    id: "indemnity",
    title: "Indemnity",
    body: (
      <p>
        You agree to indemnify and hold harmless LuxBro from any claim, loss, liability, penalty, cost or expense (including
        reasonable legal fees) arising from your use of the Service, your trades or investment decisions, content you share, your
        breach of these Terms, or your breach of any law or the rights of anyone else.
      </p>
    ),
  },
  {
    id: "termination",
    title: "Suspension and termination",
    body: (
      <p>
        LuxBro may suspend, limit or end your access at any time, for any reason or none, with or without notice, including if we
        believe you have broken these Terms. You may stop using the Service at any time. Sections that by their nature should survive
        (including those on advice, risk, intellectual property, warranties, liability, indemnity and law) continue after your access
        ends.
      </p>
    ),
  },
  {
    id: "privacy",
    title: "Privacy and cookies",
    body: (
      <>
        <p>
          We keep only what is needed to run your account: your username (your TradingView username), an optional name, your access
          status and any access end date, when you agreed to these Terms, and basic sign-in records kept by our login provider.
          Passwords are stored by our login provider in protected form and are never visible to us. The administrator&apos;s email
          address is used only for the administrator&apos;s own sign-in.
        </p>
        <p>
          The Service uses essential cookies only, to keep you signed in and remember your sign-in choice. We do not use advertising
          or tracking cookies and we do not sell your information. Your information is stored with our hosting and database
          providers, currently in India, and may be processed by them to provide the Service. You can ask LuxBro to delete your
          account and information at any time.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes",
    body: (
      <p>
        We may change the Service or these Terms at any time. When the Terms change, the version number above changes and you will be
        asked to agree again before continuing. If you do not agree to the changed Terms, stop using the Service.
      </p>
    ),
  },
  {
    id: "general",
    title: "General",
    body: (
      <ul>
        <li>
          <strong>Force majeure.</strong> We are not responsible for any failure or delay caused by events outside our reasonable
          control, including outages of exchanges, data sources, hosting, networks or power, or acts of government.
        </li>
        <li>
          <strong>Severability.</strong> If any part of these Terms is found unenforceable, the rest remains in effect and that part is
          enforced to the greatest extent allowed.
        </li>
        <li>
          <strong>No waiver.</strong> Not enforcing a right is not a waiver of it.
        </li>
        <li>
          <strong>Entire agreement.</strong> These Terms are the whole agreement between you and LuxBro about the Service and replace
          any earlier understanding.
        </li>
        <li>
          <strong>Assignment.</strong> You may not transfer your rights under these Terms. LuxBro may transfer them.
        </li>
      </ul>
    ),
  },
  {
    id: "law",
    title: "Governing law and disputes",
    body: (
      <p>
        These Terms are governed by the laws of India. Any dispute arising from or relating to them or the Service is subject to the
        exclusive jurisdiction of the courts at Bengaluru, Karnataka.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Questions and grievances",
    body: (
      <p>
        For questions, concerns, data requests or grievances about the Service, contact LuxBro through the{" "}
        <a href="https://www.tradingview.com/u/luxbro/" target="_blank" rel="noopener noreferrer">
          LuxBro TradingView profile
        </a>{" "}
        or the members&apos; group. We will try to respond within a reasonable time.
      </p>
    ),
  },
];

/** Version line, summary, contents and every section. */
export function TermsContent({ withContents = true }: { withContents?: boolean }) {
  return (
    <>
      <p className="terms-meta">
        Version {TERMS_VERSION} · Last updated {TERMS_UPDATED}
      </p>

      <div className="terms-summary">
        <p>
          <strong>In short:</strong> LuxBoom is a free educational tool. It is not investment advice, and LuxBro is not
          registered with SEBI. The data can be wrong or late. You make your own decisions and carry all the risk, and LuxBro is not
          liable for any loss. Your login is personal; don&apos;t share it or copy the data. The full terms below apply.
        </p>
      </div>

      {withContents && (
        <nav className="terms-toc" aria-label="Contents">
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title}</a>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {SECTIONS.map((s, i) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
          <h2 id={`${s.id}-title`}>
            {i + 1}. {s.title}
          </h2>
          {s.body}
        </section>
      ))}
    </>
  );
}
