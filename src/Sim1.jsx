import { useState, useEffect, useRef } from "react";

// ── 定数 ──────────────────────────────────────────────
const MAX_67 = 305319;
const MAX_50 = 227850;
const TEAL        = "#0AAFB4";
const TEAL_LIGHT  = "#E6F8F9";
const GRAY_50     = "#F7F8FA";
const GRAY_100    = "#EEEFF2";
const GRAY_300    = "#C8CAD0";
const GRAY_500    = "#8A8D96";
const GRAY_800    = "#1E2028";
const WHITE       = "#FFFFFF";

// 2025年4月〜 最新給付率
// spouseTakes14days=true → 夫婦ともに14日以上取得 → 初月80%（実質手取り100%相当）
function calcBenefit(salary, month, spouseTakes14days = false) {
  let rate;
  if (month === 1 && spouseTakes14days) rate = 0.80; // 初月特例80%
  else if (month <= 6) rate = 0.67;
  else rate = 0.50;
  const cap = month <= 6 ? MAX_67 : MAX_50;
  return Math.min(salary * rate, cap);
}

const yen = (n) => "¥" + Math.round(n).toLocaleString();

// ── 月収バケット（統計用）──────────────────────────────
function salaryBucket(s) {
  if (s < 250000) return "〜25万";
  if (s < 350000) return "25〜35万";
  if (s < 450000) return "35〜45万";
  if (s < 600000) return "45〜60万";
  return "60万〜";
}
function monthsBucket(m) {
  if (m <= 3) return "1〜3ヶ月";
  if (m <= 6) return "4〜6ヶ月";
  if (m <= 9) return "7〜9ヶ月";
  return "10〜12ヶ月";
}

// ── 統計ロギング ──────────────────────────────────────
// 初回のみ同意を取ってからログを記録する
async function logUsage(salary, months, capHit) {
  try {
    const sb = salaryBucket(salary);
    const mb = monthsBucket(months);
    const key = "sim1_stats";
    let current = { salary: {}, months: {}, capHit: { true: 0, false: 0 }, total: 0 };
    try {
      const res = await window.storage.get(key, true);
      if (res) current = JSON.parse(res.value);
    } catch (_) {}
    current.salary[sb] = (current.salary[sb] || 0) + 1;
    current.months[mb] = (current.months[mb] || 0) + 1;
    current.capHit[String(capHit)] = (current.capHit[String(capHit)] || 0) + 1;
    current.total = (current.total || 0) + 1;
    await window.storage.set(key, JSON.stringify(current), true);
  } catch (_) {}
}

async function logCTAClick() {
  try {
    const key = "sim1_cta_clicks";
    let count = 0;
    try {
      const res = await window.storage.get(key, true);
      if (res) count = parseInt(res.value, 10);
    } catch (_) {}
    await window.storage.set(key, String(count + 1), true);
  } catch (_) {}
}

// ── メインコンポーネント ──────────────────────────────
export default function Sim1() {
  const [salary,  setSalary]  = useState(380000);
  const [months,  setMonths]  = useState(6);
  const [spouseMonths, setSpouseMonths] = useState(0); // 配偶者の育休取得期間（0=なし）
  const [logDone, setLogDone] = useState(false);
  const [ctaAnim, setCtaAnim] = useState(false);
  const [consent, setConsent] = useState(false); // 統計同意フラグ
  const [showConsent, setShowConsent] = useState(true); // 同意バナー表示

  // 入力が変わったら再ログ可能にする
  useEffect(() => { setLogDone(false); }, [salary, months]);

  // 入力が変わるたびに自動でログ（同意済みの場合のみ）
  useEffect(() => {
    if (!logDone && consent) {
      const capHit = salary * 0.67 >= MAX_67;
      logUsage(salary, months, capHit).then(() => setLogDone(true));
    }
  }, [salary, months, consent, logDone]);

  const spouseTakes14days = spouseMonths >= 1; // 1ヶ月以上＝14日以上とみなす
  const monthlyData = Array.from({ length: months }, (_, i) => {
    const m = i + 1;
    return { month: m, benefit: calcBenefit(salary, m, spouseTakes14days) };
  });

  const total  = monthlyData.reduce((s, d) => s + d.benefit, 0);
  const relief = salary * 0.15 * months;
  const grand  = total + relief;
  const capHit = monthlyData[0]?.benefit >= MAX_67 - 1;
  const rate   = Math.round((monthlyData[0]?.benefit / salary) * 100);

  const handleCTA = async () => {
    await logCTAClick();
    setCtaAnim(true);
    setTimeout(() => setCtaAnim(false), 200);
  };

  const MONTH_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12];

  return (
    <div style={{
      minHeight: "100vh",
      background: GRAY_50,
      fontFamily: "'DM Sans', 'Hiragino Kaku Gothic ProN', sans-serif",
      maxWidth: 430,
      margin: "0 auto",
      paddingBottom: 48,
    }}>

      {/* ── ヘッダー ── */}
      <div style={{
        background: WHITE,
        borderBottom: `1px solid ${GRAY_100}`,
        padding: "20px 20px 16px",
        position: "sticky", top: 0, zIndex: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: TEAL_LIGHT,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 18, flexShrink: 0,
          }}>👶</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: GRAY_800 }}>
              育休給付金シミュレーター
            </div>
            <div style={{ fontSize: 11, color: GRAY_500, marginTop: 1 }}>
              2025年度版 · 入力するだけで即計算
            </div>
          </div>
        </div>
      </div>

      <div style={{ padding: "0 16px" }}>

        {/* ── 統計同意バナー（シンプル版）── */}
        {showConsent && (
          <div style={{
            background: TEAL_LIGHT,
            borderRadius: 14, padding: "14px 16px",
            marginTop: 16, display: "flex",
            alignItems: "flex-start", gap: 10,
          }}>
            <span style={{ fontSize: 18, flexShrink: 0 }}>📊</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: GRAY_800, marginBottom: 4 }}>
                利用データの匿名統計について
              </div>
              <div style={{ fontSize: 11, color: GRAY_500, lineHeight: 1.7 }}>
                「何ヶ月取る人が多いか」などの傾向を集計し、今後のコンテンツに活かします。
                個人を特定する情報は一切収集しません。
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button onClick={() => { setConsent(true); setShowConsent(false); }} style={{
                  background: TEAL, border: "none", borderRadius: 8,
                  padding: "8px 16px", color: WHITE,
                  fontSize: 12, fontWeight: 700, cursor: "pointer",
                }}>OK、続ける</button>
                <button onClick={() => setShowConsent(false)} style={{
                  background: "transparent", border: `1px solid ${GRAY_300}`,
                  borderRadius: 8, padding: "8px 14px",
                  color: GRAY_500, fontSize: 12, cursor: "pointer",
                }}>スキップ</button>
              </div>
            </div>
          </div>
        )}

        {/* ── 月収入力 ── */}
        <div style={{
          background: WHITE, borderRadius: 16,
          padding: "20px 20px 18px",
          marginTop: 16,
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: GRAY_500, letterSpacing: "0.08em", marginBottom: 12 }}>
            STEP 1 · 月収（額面）
          </div>

          <div style={{
            fontSize: 40, fontWeight: 800, color: GRAY_800,
            letterSpacing: "-0.03em", marginBottom: 4, lineHeight: 1,
          }}>
            {(salary / 10000).toFixed(salary % 10000 === 0 ? 0 : 1)}
            <span style={{ fontSize: 18, fontWeight: 600, color: GRAY_500, marginLeft: 4 }}>万円</span>
          </div>

          {capHit && (
            <div style={{
              display: "inline-flex", alignItems: "center", gap: 5,
              background: TEAL_LIGHT, borderRadius: 20,
              padding: "3px 10px", marginBottom: 12,
            }}>
              <span style={{ fontSize: 10, color: TEAL, fontWeight: 700 }}>
                給付金が上限額に達しています（月30.5万円）
              </span>
            </div>
          )}

          <input type="range"
            min={150000} max={800000} step={10000}
            value={salary}
            onChange={e => setSalary(Number(e.target.value))}
            style={{
              width: "100%", accentColor: TEAL,
              cursor: "pointer", marginBottom: 14, display: "block",
            }}
          />

          <div style={{ display: "flex", gap: 8 }}>
            {[250000, 350000, 450000, 600000].map(v => (
              <button key={v} onClick={() => setSalary(v)} style={{
                flex: 1,
                background: salary === v ? TEAL : GRAY_100,
                border: "none", borderRadius: 10,
                padding: "9px 0",
                color: salary === v ? WHITE : GRAY_500,
                fontSize: 12, fontWeight: 700,
                cursor: "pointer", transition: "all 0.15s",
              }}>
                {v / 10000}万
              </button>
            ))}
          </div>
        </div>

        {/* ── 取得期間 ── */}
        <div style={{
          background: WHITE, borderRadius: 16,
          padding: "20px 20px 18px",
          marginTop: 12,
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: GRAY_500, letterSpacing: "0.08em", marginBottom: 14 }}>
            STEP 2 · 取得期間
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {MONTH_OPTIONS.map(m => {
              const selected = months === m;
              return (
                <button key={m} onClick={() => setMonths(m)} style={{
                  background: selected ? TEAL : GRAY_100,
                  border: "none", borderRadius: 12,
                  padding: "14px 8px",
                  color: selected ? WHITE : GRAY_800,
                  fontSize: 15, fontWeight: 700,
                  cursor: "pointer", transition: "all 0.15s",
                  position: "relative",
                }}>
                  {m}
                  <span style={{ fontSize: 11, fontWeight: 400, marginLeft: 1 }}>ヶ月</span>
                  {m === 6 && (
                    <div style={{
                      position: "absolute", top: -6, right: -6,
                      background: selected ? WHITE : TEAL,
                      color: selected ? TEAL : WHITE,
                      fontSize: 9, fontWeight: 800,
                      borderRadius: 20, padding: "2px 6px",
                    }}>推奨</div>
                  )}
                </button>
              );
            })}
          </div>

          {/* ── 配偶者の育休取得期間 ── */}
          <div style={{
            marginTop: 12,
            background: spouseTakes14days ? TEAL_LIGHT : "rgba(255,255,255,0.7)",
            border: spouseTakes14days ? `1px solid ${TEAL}` : `1px solid ${GRAY_100}`,
            borderRadius: 12, padding: "14px 16px", transition: "all 0.2s",
          }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
              <div>
                <div style={{ fontSize:13, fontWeight:700, color:GRAY_800 }}>配偶者も育休を取りますか？</div>
                <div style={{ fontSize:10, color:GRAY_500, marginTop:2, lineHeight:1.5 }}>
                  夫婦ともに14日以上取得すると、初月の給付率が<strong style={{color:TEAL}}>67%→80%</strong>に（2025年4月〜制度）
                </div>
              </div>
              <div style={{ fontSize:13, fontWeight:800, color:spouseTakes14days?TEAL:GRAY_500 }}>
                {spouseMonths === 0 ? "なし" : `${spouseMonths}ヶ月`}
              </div>
            </div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
              {["なし","1ヶ月","2ヶ月","3ヶ月","6ヶ月","12ヶ月"].map(opt => {
                const val = opt === "なし" ? 0 : parseInt(opt);
                const sel = spouseMonths === val;
                return (
                  <button key={opt} onClick={() => setSpouseMonths(val)} style={{
                    background: sel ? TEAL : GRAY_100,
                    border:"none", borderRadius:8, padding:"7px 14px",
                    color: sel ? WHITE : GRAY_500,
                    fontSize:12, fontWeight:700, cursor:"pointer", transition:"all 0.15s",
                  }}>{opt}</button>
                );
              })}
            </div>
            {spouseTakes14days && (
              <div style={{
                marginTop:10, padding:"8px 12px",
                background:"rgba(10,175,180,0.08)", borderRadius:8,
                fontSize:11, color:TEAL, fontWeight:700,
              }}>
                🎉 初月の給付率が80%になります（実質手取り100%相当）
              </div>
            )}
          </div>

          {/* 7ヶ月目以降の警告：常に固定テキスト */}
          {months >= 7 && (
            <div style={{
              marginTop: 12, padding: "10px 14px",
              background: "#FFF8ED", borderRadius: 10,
              fontSize: 11, color: "#B45309", lineHeight: 1.6,
            }}>
              ⚠️ 7ヶ月目から給付率が <strong>67% → 50%</strong> に下がります
            </div>
          )}
        </div>

        {/* ── 結果（ボタンなし・即時表示）── */}
        <div style={{ marginTop: 20 }}>

          {/* サマリーカード */}
          <div style={{
            background: TEAL, borderRadius: 20,
            padding: "22px 20px",
            boxShadow: `0 8px 24px ${TEAL}44`,
          }}>
            <div style={{
              fontSize: 11, fontWeight: 600,
              color: "rgba(255,255,255,0.7)",
              letterSpacing: "0.08em", marginBottom: 16,
            }}>
              RESULT · {months}ヶ月分の給付金
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {[
                { label: "初月の給付金",    value: yen(monthlyData[0]?.benefit || 0), sub: `月収の${rate}%${spouseTakes14days?" (初月80%特例)":""}` },
                { label: "給付金の合計",    value: yen(total),  sub: `${months}ヶ月分` },
                { label: "社保免除（概算）", value: yen(relief), sub: "育休中の全期間" },
                { label: "合計サポート額",   value: yen(grand),  sub: "給付金＋社保免除", highlight: true },
              ].map((item, i) => (
                <div key={i} style={{
                  background: item.highlight ? WHITE : "rgba(255,255,255,0.15)",
                  borderRadius: 14, padding: "14px",
                }}>
                  <div style={{
                    fontSize: 10,
                    color: item.highlight ? GRAY_500 : "rgba(255,255,255,0.7)",
                    marginBottom: 4, lineHeight: 1.4,
                  }}>{item.label}</div>
                  <div style={{
                    fontSize: 18, fontWeight: 800,
                    color: item.highlight ? TEAL : WHITE,
                    letterSpacing: "-0.02em", lineHeight: 1,
                  }}>{item.value}</div>
                  <div style={{
                    fontSize: 10, marginTop: 3,
                    color: item.highlight ? GRAY_500 : "rgba(255,255,255,0.5)",
                  }}>{item.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 月別内訳 */}
          <div style={{
            background: WHITE, borderRadius: 16,
            padding: "20px", marginTop: 12,
            boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
          }}>
            <div style={{
              fontSize: 11, fontWeight: 600,
              color: GRAY_500, letterSpacing: "0.08em", marginBottom: 14,
            }}>
              月別内訳
            </div>
            {monthlyData.map(d => {
              const pct = (d.benefit / MAX_67) * 100;
              const hit = d.benefit >= (d.month <= 6 ? MAX_67 - 1 : MAX_50 - 1);
              return (
                <div key={d.month} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{
                        fontSize: 12, color: GRAY_500,
                        minWidth: 44, fontFamily: "monospace",
                      }}>
                        {d.month}ヶ月目
                      </span>
                      <span style={{
                        fontSize: 9, fontWeight: 700,
                        background: d.month <= 6 ? TEAL_LIGHT : GRAY_100,
                        color: d.month <= 6 ? TEAL : GRAY_500,
                        borderRadius: 6, padding: "2px 7px",
                      }}>
                        {d.month === 1 && spouseTakes14days ? "80%" : d.month <= 6 ? "67%" : "50%"}
                      </span>
                      {hit && (
                        <span style={{
                          fontSize: 9, fontWeight: 700,
                          background: "#FEF9C3", color: "#A16207",
                          borderRadius: 6, padding: "2px 7px",
                        }}>上限</span>
                      )}
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: GRAY_800 }}>
                      {yen(d.benefit)}
                    </span>
                  </div>
                  <div style={{ height: 4, background: GRAY_100, borderRadius: 99, overflow: "hidden" }}>
                    <div style={{
                      height: "100%", borderRadius: 99,
                      background: d.month === 1 && spouseTakes14days ? "#f59e0b" : d.month <= 6 ? TEAL : GRAY_300,
                      width: `${Math.min(pct, 100)}%`,
                      transition: "width 0.4s ease",
                    }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* 注意事項 */}
          <div style={{
            background: WHITE, borderRadius: 14,
            padding: "14px 16px", marginTop: 12,
            boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
          }}>
            <div style={{ fontSize: 10, color: GRAY_500, lineHeight: 1.8 }}>
              ※ 給付金は概算です（前半67%・後半50%、上限あり）<br />
              ※ 社保免除額は月収×15%の概算です<br />
              ※ 正確な金額はハローワークにご確認ください
            </div>
          </div>

          {/* CTA */}
          <div style={{
            background: GRAY_800, borderRadius: 20,
            padding: "24px 20px", marginTop: 12,
            textAlign: "center",
          }}>
            <div style={{ fontSize: 11, color: GRAY_300, marginBottom: 12, lineHeight: 1.8 }}>
              給付金の受給タイミング最適化<br />
              賞与月と育休開始日の設計<br />
              社内で最初期に取得した根回しの全記録
            </div>
            <button onClick={handleCTA} style={{
              width: "100%",
              background: ctaAnim ? "#087d81" : WHITE,
              border: "none", borderRadius: 12,
              padding: "16px 0",
              color: ctaAnim ? WHITE : GRAY_800,
              fontSize: 13, fontWeight: 700,
              cursor: "pointer", transition: "all 0.15s",
              letterSpacing: "0.02em",
            }}>
              無料noteで続きを読む →
            </button>
            <div style={{ fontSize: 10, color: GRAY_500, marginTop: 10 }}>
              育休中の家計シミュレーターも無料で使えます
            </div>
            <button style={{
              marginTop: 8, background: "transparent",
              border: `1px solid rgba(255,255,255,0.15)`,
              borderRadius: 10, padding: "12px 0",
              width: "100%",
              color: GRAY_300, fontSize: 12, fontWeight: 600,
              cursor: "pointer",
            }}>
              家計シミュレーターへ →
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
