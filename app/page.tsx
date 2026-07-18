'use client';
import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { createClient } from '@supabase/supabase-js';

// ── EDIT THESE BEFORE DEPLOY ────────────────────────────────────────────────
const BRAND            = 'Digipin';
const CONTACT_EMAIL    = 'support@digipin.io';
const X_LINK           = 'https://x.com/digipin';
const IG_LINK          = 'https://instagram.com/digipin';
const PARTNER_COUNT    = 250;          // ← number of redemption partners, adjust to real figure
const VALIDITY_MONTHS  = 36;           // ← how long a voucher stays valid
const DELIVERY_MINUTES = 5;            // ← typical time to email a code after payment confirms

// ── PAYMENT CONFIG ───────────────────────────────────────────────────────────
const IBAN          = 'DE00 0000 0000 0000 0000 00'; // ← eintragen
const IBAN_HOLDER    = 'Digipin GmbH';                 // ← eintragen
const BTC_WALLET     = 'bc1qc0ypgu2ctjap23rc8ec4afj25pyleh6pk92pma'; // ← eintragen
const BTC_EUR_RATE   = 58000;          // grober Kurs für Anzeige, KEIN Live-Feed

// ── VOUCHER DENOMINATIONS ────────────────────────────────────────────────────
const DENOMINATIONS = [20, 50, 100, 250, 500, 1000];

// ── Supabase client ───────────────────────────────────────────────────────────
const supabase =
  typeof window !== 'undefined' &&
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    : null;

function makeOrderRef() {
  return 'DP-' + Math.random().toString(36).slice(2, 8).toUpperCase();
}

// ── Copy-to-clipboard hook ────────────────────────────────────────────────────
function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return { copied, copy };
}

// ── Animated counter ──────────────────────────────────────────────────────────
function Counter({ to, prefix = '', suffix = '' }: { to: number; prefix?: string; suffix?: string }) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min((now - start) / 1200, 1);
        setVal(Math.floor(p * to));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.3 });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [to]);
  return <span ref={ref}>{prefix}{val.toLocaleString()}{suffix}</span>;
}

// ── Decorative "digital pin" field — floating digits + scan grid ────────────
function PinField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let W = (canvas.width = canvas.offsetWidth);
    let H = (canvas.height = canvas.offsetHeight);

    const digits = Array.from({ length: 34 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H + H * 0.3,
      speed: 0.12 + Math.random() * 0.3,
      char: Math.floor(Math.random() * 10).toString(),
      flip: Math.random() * 240 + 60,
      t: Math.random() * 240,
      hue: Math.random() > 0.5 ? '#00d9ff' : '#8b5cf6',
      size: 11 + Math.random() * 9,
    }));

    let raf: number;
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      digits.forEach(d => {
        d.y -= d.speed;
        d.t += 1;
        if (d.y < -20) { d.y = H + 20; d.x = Math.random() * W; }
        if (d.t > d.flip) { d.char = Math.floor(Math.random() * 10).toString(); d.t = 0; }
        ctx.font = `${d.size}px monospace`;
        ctx.fillStyle = d.hue + '66';
        ctx.shadowColor = d.hue;
        ctx.shadowBlur = 6;
        ctx.fillText(d.char, d.x, d.y);
        ctx.shadowBlur = 0;
      });
      raf = requestAnimationFrame(draw);
    };
    draw();

    const onResize = () => { W = canvas.width = canvas.offsetWidth; H = canvas.height = canvas.offsetHeight; };
    window.addEventListener('resize', onResize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); };
  }, []);
  return <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.6 }} />;
}

// ── Logo mark ──────────────────────────────────────────────────────────────
function Mark({ size = 32 }: { size?: number }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: size * 0.28, flexShrink: 0,
      background: 'linear-gradient(135deg,#00d9ff,#8b5cf6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'monospace', fontWeight: 900, color: '#04060d', fontSize: size * 0.52,
    }}>D</div>
  );
}

// ── Voucher shop (cart + checkout) ───────────────────────────────────────────
function VoucherShop() {
  const topRef = useRef<HTMLDivElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);
  const prevCartLen = useRef(0);
  const isFirstRender = useRef(true);

  const [cart, setCart] = useState<{ amount: number; qty: number }[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [payment, setPayment] = useState<'bank' | 'btc'>('bank');
  const [form, setForm] = useState({ name: '', email: '' });
  const [submitting, setSubmitting] = useState(false);
  const [orderResult, setOrderResult] = useState<{ ref: string; total: number; totalBtc: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [checkoutOpen, orderResult]);

  useEffect(() => {
    if (cart.length > prevCartLen.current) {
      setTimeout(() => cartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    }
    prevCartLen.current = cart.length;
  }, [cart]);

  const addToCart = (amount: number) => {
    setCart(c => {
      const idx = c.findIndex(i => i.amount === amount);
      if (idx >= 0) { const next = [...c]; next[idx] = { ...next[idx], qty: next[idx].qty + 1 }; return next; }
      return [...c, { amount, qty: 1 }];
    });
  };
  const changeQty = (amount: number, delta: number) => {
    setCart(c => c
      .map(i => i.amount === amount ? { ...i, qty: i.qty + delta } : i)
      .filter(i => i.qty > 0));
  };

  const total = cart.reduce((sum, i) => sum + i.amount * i.qty, 0);
  const totalBtc = (total / BTC_EUR_RATE).toFixed(6);
  const canSubmit = form.name && form.email && cart.length > 0;

  const submitOrder = async () => {
    if (!canSubmit) { setError('Please fill in your name and email.'); return; }
    setSubmitting(true);
    setError('');
    const ref = makeOrderRef();
    try {
      if (supabase) {
        const { error: dbError } = await supabase.from('orders').insert({
          order_ref: ref,
          items: cart,
          name: form.name,
          email: form.email,
          payment_method: payment,
          payment_status: 'pending',
          total_amount: total,
        });
        if (dbError) throw dbError;
      }
      setOrderResult({ ref, total, totalBtc });
      setCart([]);
    } catch (e) {
      setError('Something went wrong. Please try again or reach out to us directly by email.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Confirmation screen ──
  if (orderResult) {
    return (
      <div ref={topRef} style={{ maxWidth: 560, margin: '0 auto', textAlign: 'center', scrollMarginTop: 80 }}>
        <div style={{ fontSize: 40, marginBottom: 14 }}>✓</div>
        <h3 style={{ fontSize: 22, fontWeight: 700, marginBottom: 10 }}>Order received</h3>
        <p style={{ color: '#9aa3b8', marginBottom: 24 }}>
          Your order number: <strong style={{ color: '#00d9ff', fontFamily: 'monospace' }}>{orderResult.ref}</strong><br />
          Your voucher code(s) will be emailed to <strong>{form.email || 'you'}</strong> within {DELIVERY_MINUTES} minutes of payment confirming.
        </p>

        {payment === 'bank' && (
          <div style={{ background: 'rgba(0,217,255,0.05)', border: '1px solid rgba(0,217,255,0.25)', borderRadius: 14, padding: 20, textAlign: 'left', fontSize: 13, lineHeight: 1.8 }}>
            <div><strong>IBAN:</strong> {IBAN}</div>
            <div><strong>Recipient:</strong> {IBAN_HOLDER}</div>
            <div><strong>Amount:</strong> €{orderResult.total.toFixed(2)}</div>
            <div><strong>Reference:</strong> {orderResult.ref}</div>
            <div style={{ color: '#8b93a7', marginTop: 8 }}>
              Please include the order number as the payment reference — otherwise we can't match your payment.
            </div>
          </div>
        )}

        {payment === 'btc' && (
          <div style={{ background: 'rgba(139,92,246,0.06)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 14, padding: 20, textAlign: 'left', fontSize: 13, lineHeight: 1.8 }}>
            <div style={{ wordBreak: 'break-all' }}><strong>BTC address:</strong> {BTC_WALLET}</div>
            <div><strong>Approx. amount:</strong> ~{orderResult.totalBtc} BTC <span style={{ color: '#8b93a7' }}>(rate fluctuates — feel free to double-check the current price)</span></div>
            <div style={{ color: '#8b93a7', marginTop: 8 }}>
              After paying, email us a screenshot with order number {orderResult.ref} so we can match it quickly.
            </div>
          </div>
        )}

        <p style={{ fontSize: 12, color: '#8b93a7', marginTop: 20 }}>
          Questions or want to cancel? Email us: <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: '#00d9ff', textDecoration: 'none' }}>{CONTACT_EMAIL}</a>
        </p>
      </div>
    );
  }

  // ── Checkout form ──
  if (checkoutOpen) {
    return (
      <div ref={topRef} style={{ maxWidth: 480, margin: '0 auto', scrollMarginTop: 80 }}>
        <button onClick={() => setCheckoutOpen(false)} style={{ background: 'none', border: 'none', color: '#8b93a7', cursor: 'pointer', marginBottom: 16, fontSize: 13 }}>← back</button>

        <div style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
          <input placeholder="Name*" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            style={{ padding: '11px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.03)', color: '#eee', fontSize: 14 }} />
          <input placeholder="Email* — your codes are sent here" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            style={{ padding: '11px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.03)', color: '#eee', fontSize: 14 }} />
        </div>

        <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 13, letterSpacing: '0.05em', color: '#00d9ff' }}>PAYMENT METHOD</div>
        <div style={{ display: 'grid', gap: 8, marginBottom: 20 }}>
          {[
            { id: 'bank', label: 'Bank transfer (SEPA)' },
            { id: 'btc', label: 'Bitcoin (BTC)' },
          ].map(p => (
            <label key={p.id} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderRadius: 10, cursor: 'pointer',
              border: `1px solid ${payment === p.id ? '#00d9ff' : 'rgba(255,255,255,0.12)'}`,
              background: payment === p.id ? 'rgba(0,217,255,0.08)' : 'transparent', fontSize: 14,
            }}>
              <input type="radio" checked={payment === p.id} onChange={() => setPayment(p.id as any)} />
              {p.label}
            </label>
          ))}
          <label style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderRadius: 10, cursor: 'not-allowed',
            border: '1px solid rgba(255,255,255,0.06)', background: 'transparent', fontSize: 14, color: '#555',
          }}>
            <input type="radio" disabled checked={false} />
            Credit / debit card
            <span style={{ marginLeft: 'auto', fontSize: 11, color: '#555' }}>coming soon</span>
          </label>
        </div>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 14, marginBottom: 18 }}>
          {cart.map(i => (
            <div key={i.amount} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#9aa3b8', marginBottom: 4 }}>
              <span>{i.qty}× €{i.amount} voucher</span><span>€{(i.amount * i.qty).toFixed(2)}</span>
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 17, marginTop: 10 }}>
            <span>Total</span><span style={{ color: '#00d9ff' }}>€{total.toFixed(2)}</span>
          </div>
        </div>

        {error && <div style={{ color: '#ff6b6b', fontSize: 13, marginBottom: 12 }}>{error}</div>}

        <button onClick={submitOrder} disabled={submitting} style={{
          width: '100%', padding: '14px 0', borderRadius: 999, border: 'none', cursor: submitting ? 'default' : 'pointer',
          background: 'linear-gradient(135deg,#00d9ff,#8b5cf6)', color: '#04060d', fontWeight: 800, fontSize: 15,
          opacity: submitting ? 0.6 : 1,
        }}>{submitting ? 'Placing order…' : 'Place order'}</button>
      </div>
    );
  }

  // ── Denomination grid + cart ──
  return (
    <div ref={topRef} style={{ maxWidth: 920, margin: '0 auto', scrollMarginTop: 80 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 16 }}>
        {DENOMINATIONS.map(amount => {
          const inCart = cart.find(i => i.amount === amount);
          return (
            <div key={amount} style={{
              background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(0,217,255,0.18)',
              borderRadius: 16, padding: '22px 18px', textAlign: 'center',
            }}>
              <div style={{ fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.2em', color: '#8b93a7', marginBottom: 8 }}>VOUCHER</div>
              <div style={{ fontSize: 30, fontWeight: 800, marginBottom: 16 }}>€{amount}</div>
              {!inCart ? (
                <button onClick={() => addToCart(amount)} style={{
                  width: '100%', padding: '10px 0', borderRadius: 10, border: 'none', cursor: 'pointer',
                  background: 'rgba(0,217,255,0.14)', color: '#00d9ff', fontWeight: 700, fontSize: 13,
                }}>Add to cart</button>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
                  <button onClick={() => changeQty(amount, -1)} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid rgba(255,255,255,0.15)', background: 'transparent', color: '#eee', cursor: 'pointer' }}>−</button>
                  <span style={{ fontWeight: 700, minWidth: 18 }}>{inCart.qty}</span>
                  <button onClick={() => changeQty(amount, 1)} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid rgba(255,255,255,0.15)', background: 'transparent', color: '#eee', cursor: 'pointer' }}>+</button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {cart.length > 0 && (
        <div ref={cartRef} style={{ marginTop: 30, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(0,217,255,0.18)', borderRadius: 16, padding: 20, scrollMarginTop: 80 }}>
          <div style={{ fontWeight: 700, marginBottom: 12 }}>Cart</div>
          {cart.map(i => (
            <div key={i.amount} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 13 }}>
              <span>{i.qty}× €{i.amount} voucher</span>
              <span style={{ color: '#00d9ff', fontFamily: 'monospace' }}>€{(i.amount * i.qty).toFixed(2)}</span>
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14, fontWeight: 700 }}>
            <span>Total</span><span>€{total.toFixed(2)}</span>
          </div>
          <button onClick={() => setCheckoutOpen(true)} style={{
            width: '100%', marginTop: 16, padding: '13px 0', borderRadius: 999, border: 'none', cursor: 'pointer',
            background: 'linear-gradient(135deg,#00d9ff,#8b5cf6)', color: '#04060d', fontWeight: 800, fontSize: 15,
          }}>Checkout →</button>
        </div>
      )}
    </div>
  );
}

// ── FAQ ────────────────────────────────────────────────────────────────────
const FAQS = [
  { q: 'How fast do I get my voucher?', a: `Once your payment is confirmed, your voucher code is emailed within about ${DELIVERY_MINUTES} minutes. Bank transfers can take a little longer to clear than Bitcoin.` },
  { q: 'Where can I redeem it?', a: `Your voucher works at any of our ${PARTNER_COUNT}+ partner stores. The full, up-to-date partner list is available on our partner directory.` },
  { q: 'Does it expire?', a: `Every voucher stays valid for ${VALIDITY_MONTHS} months from the date it's issued.` },
  { q: 'Can I split a voucher across multiple purchases?', a: 'Yes — most partners let you use part of the balance and keep the remainder for a later purchase. Check the specific partner\'s redemption terms.' },
  { q: 'Can I get a refund?', a: 'Unused vouchers can be refunded within 14 days of purchase, provided the code has not been redeemed. Contact us and we\'ll take care of it.' },
  { q: 'What payment methods do you accept?', a: 'Bank transfer (SEPA) and Bitcoin today, with card payments coming soon.' },
];

function FAQ() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div style={{ maxWidth: 680, margin: '0 auto', display: 'grid', gap: 10 }}>
      {FAQS.map((f, i) => (
        <div key={i} style={{ border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, overflow: 'hidden', background: 'rgba(255,255,255,0.02)' }}>
          <button onClick={() => setOpen(o => o === i ? null : i)} style={{
            width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer',
            padding: '16px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            color: '#eee', fontWeight: 600, fontSize: 14.5,
          }}>
            {f.q}
            <span style={{ color: '#00d9ff', transform: open === i ? 'rotate(45deg)' : 'none', transition: 'transform 0.2s', fontSize: 18 }}>+</span>
          </button>
          <AnimatePresence initial={false}>
            {open === i && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}>
                <div style={{ padding: '0 18px 16px', color: '#9aa3b8', fontSize: 13.5, lineHeight: 1.7 }}>{f.a}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}

// ── Nav ────────────────────────────────────────────────────────────────────
function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const links = [
    { id: 'how', label: 'How it works' },
    { id: 'vouchers', label: 'Vouchers' },
    { id: 'faq', label: 'FAQ' },
  ];
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setMenuOpen(false);
  };
  return (
    <>
      <nav style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px', height: 56,
        background: scrolled ? 'rgba(6,8,16,0.9)' : 'transparent',
        backdropFilter: scrolled ? 'blur(14px)' : 'none',
        borderBottom: scrolled ? '1px solid rgba(0,217,255,0.15)' : '1px solid transparent',
        transition: 'background 0.35s, border-color 0.35s',
      }}>
        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
          <Mark size={30} />
          <span style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em', color: '#eee' }}>{BRAND}</span>
        </button>
        <div className="dp-nav-desktop" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {links.map(l => (
            <button key={l.id} onClick={() => scrollTo(l.id)} style={{
              background: 'none', border: '1px solid transparent', borderRadius: 99,
              padding: '5px 14px', cursor: 'pointer', fontFamily: 'monospace', fontSize: 12,
              color: 'rgba(255,255,255,0.55)', letterSpacing: '0.05em',
            }}>{l.label}</button>
          ))}
        </div>
        <div className="dp-nav-cta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => scrollTo('vouchers')} style={{
            background: 'rgba(0,217,255,0.14)', border: '1px solid rgba(0,217,255,0.4)', cursor: 'pointer',
            borderRadius: 99, padding: '6px 18px', fontFamily: 'monospace', fontSize: 12,
            fontWeight: 700, color: '#00d9ff', letterSpacing: '0.08em',
          }}>Buy a voucher →</button>
        </div>
        <button onClick={() => setMenuOpen(o => !o)} className="dp-nav-mobile-btn"
          style={{ background: 'none', border: 'none', display: 'none', flexDirection: 'column', gap: 5 }}>
          {[0, 1, 2].map(i => (
            <span key={i} style={{ width: 22, height: 1.5, background: '#00d9ff', borderRadius: 99,
              transform: menuOpen ? (i === 0 ? 'translateY(6.5px) rotate(45deg)' : i === 2 ? 'translateY(-6.5px) rotate(-45deg)' : 'scaleX(0)') : 'none',
              transition: 'all 0.25s' }} />
          ))}
        </button>
      </nav>
      <div style={{
        position: 'fixed', top: 56, left: 0, right: 0, zIndex: 99,
        background: 'rgba(6,8,16,0.97)', backdropFilter: 'blur(14px)',
        overflow: 'hidden', maxHeight: menuOpen ? 260 : 0, transition: 'max-height 0.3s ease',
      }}>
        <div style={{ padding: '12px 20px 20px' }}>
          {links.map(l => (
            <button key={l.id} onClick={() => scrollTo(l.id)} style={{
              display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none',
              padding: '11px 16px', fontFamily: 'monospace', fontSize: 14, color: 'rgba(255,255,255,0.6)',
            }}>{l.label}</button>
          ))}
          <button onClick={() => scrollTo('vouchers')} style={{
            display: 'block', width: '100%', marginTop: 8, background: 'rgba(0,217,255,0.12)',
            border: '1px solid rgba(0,217,255,0.35)', borderRadius: 10, padding: '12px 16px', cursor: 'pointer',
            fontFamily: 'monospace', fontSize: 14, fontWeight: 700, color: '#00d9ff', textAlign: 'center',
          }}>Buy a voucher →</button>
        </div>
      </div>
      <style>{`
        .dp-nav-desktop { display: flex !important; }
        .dp-nav-mobile-btn { display: none !important; }
        .dp-nav-cta { display: inline-flex !important; }
        @media (max-width: 680px) {
          .dp-nav-desktop { display: none !important; }
          .dp-nav-mobile-btn { display: flex !important; }
          .dp-nav-cta { display: none !important; }
        }
        html { scroll-behavior: smooth; }
        [id] { scroll-margin-top: 72px; }
        body { background: #060814; }
      `}</style>
    </>
  );
}

export default function Digipin() {
  const { copied, copy } = useCopy();
  const fadeUp = {
    initial: { opacity: 0, y: 28 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-60px' },
    transition: { duration: 0.6 },
  };

  return (
    <div style={{ background: '#060814', color: '#eee', minHeight: '100vh', fontFamily: 'system-ui, sans-serif', paddingTop: 56 }}>
      <Nav />

      {/* ── Hero ──────────────────────────────────────────────────── */}
      <section style={{ position: 'relative', overflow: 'hidden', textAlign: 'center', padding: '96px 20px 80px' }}>
        <PinField />
        <motion.div style={{ position: 'relative', zIndex: 1 }}
          initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>

          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 22 }}>
            <Mark size={64} />
          </div>

          <div style={{ fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.3em', color: '#8b5cf6', marginBottom: 18 }}>
            DIGITAL GIFT VOUCHERS
          </div>
          <h1 style={{ fontSize: 'clamp(2.4rem, 6vw, 4.2rem)', fontWeight: 800, lineHeight: 1.05, marginBottom: 20 }}>
            {BRAND}
          </h1>
          <p style={{ maxWidth: 560, margin: '0 auto', fontSize: 18, color: '#9aa3b8', lineHeight: 1.6 }}>
            Buy a digital voucher in seconds, from €20 to €1000, and redeem it at any store in our partner network.
            No plastic, no waiting — the code lands straight in your inbox.
          </p>

          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', marginTop: 36, flexWrap: 'wrap' }}>
            <motion.button onClick={() => document.getElementById('vouchers')?.scrollIntoView({ behavior: 'smooth' })}
              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}
              style={{ background: 'linear-gradient(135deg,#00d9ff,#8b5cf6)', color: '#04060d', fontWeight: 800, border: 'none', cursor: 'pointer',
                padding: '14px 34px', borderRadius: 999, fontSize: 16 }}>
              Buy a voucher →
            </motion.button>
            <motion.button onClick={() => document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })}
              whileHover={{ scale: 1.05 }}
              style={{ border: '1px solid rgba(139,92,246,0.4)', color: '#c4b5fd', fontWeight: 700, background: 'none', cursor: 'pointer',
                padding: '14px 30px', borderRadius: 999, fontSize: 16 }}>
              How it works
            </motion.button>
          </div>

          <div onClick={() => copy(CONTACT_EMAIL)} style={{
            marginTop: 34, display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer',
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(0,217,255,0.25)',
            borderRadius: 99, padding: '8px 18px', fontFamily: 'monospace', fontSize: 12, color: '#ccc',
          }}>
            <span style={{ opacity: 0.6 }}>Support:</span>
            <span>{CONTACT_EMAIL}</span>
            <span style={{ color: copied ? '#00d9ff' : '#666' }}>{copied ? '✓ copied' : '⧉'}</span>
          </div>
        </motion.div>
      </section>

      {/* ── Stats ─────────────────────────────────────────────────── */}
      <motion.section {...fadeUp} style={{ padding: '20px 20px 70px' }}>
        <div style={{ maxWidth: 780, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 14 }}>
          {[
            { label: 'Denominations', display: <>€20 – €1000</> },
            { label: 'Redemption partners', display: <Counter to={PARTNER_COUNT} suffix="+" /> },
            { label: 'Delivery time', display: <>~{DELIVERY_MINUTES} min</> },
            { label: 'Validity', display: <>{VALIDITY_MONTHS} months</> },
          ].map((s, i) => (
            <div key={i} style={{ background: 'rgba(0,217,255,0.05)', border: '1px solid rgba(0,217,255,0.15)',
              borderRadius: 16, padding: '20px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 800, fontFamily: 'monospace', color: '#00d9ff' }}>{s.display}</div>
              <div style={{ fontSize: 11, color: '#8b93a7', marginTop: 6, letterSpacing: '0.1em', textTransform: 'uppercase' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* ── How it works ──────────────────────────────────────────── */}
      <motion.section id="how" {...fadeUp} style={{ maxWidth: 720, margin: '0 auto', padding: '60px 24px' }}>
        <div style={{ fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.3em', color: '#8b5cf6', marginBottom: 14, textAlign: 'center' }}>
          HOW IT WORKS
        </div>
        <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 30, textAlign: 'center' }}>Three steps to a redeemable code</h2>
        <div style={{ display: 'grid', gap: 14 }}>
          {[
            { n: '1', t: 'Choose an amount and pay', d: 'Pick any denomination from €20 to €1000, add it to your cart, and pay by bank transfer or Bitcoin.' },
            { n: '2', t: 'Get your code by email', d: `Once payment is confirmed, your voucher code arrives in your inbox — typically within ${DELIVERY_MINUTES} minutes.` },
            { n: '3', t: 'Redeem at any partner', d: `Use the code at checkout with any of our ${PARTNER_COUNT}+ partner stores, online or in person.` },
          ].map(s => (
            <div key={s.n} style={{ display: 'flex', gap: 14, alignItems: 'flex-start',
              background: 'rgba(0,217,255,0.04)', border: '1px solid rgba(0,217,255,0.12)', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: 20, color: '#00d9ff' }}>{s.n}</div>
              <div>
                <div style={{ fontWeight: 700, marginBottom: 3 }}>{s.t}</div>
                <div style={{ fontSize: 13, color: '#8b93a7' }}>{s.d}</div>
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* ── Vouchers ──────────────────────────────────────────────── */}
      <motion.section id="vouchers" {...fadeUp} style={{ background: 'rgba(255,255,255,0.02)', padding: '70px 24px' }}>
        <div style={{ fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.3em', color: '#8b5cf6', marginBottom: 14, textAlign: 'center' }}>
          VOUCHERS
        </div>
        <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 30, textAlign: 'center' }}>Pick an amount</h2>
        <VoucherShop />
      </motion.section>

      {/* ── FAQ ───────────────────────────────────────────────────── */}
      <motion.section id="faq" {...fadeUp} style={{ background: 'rgba(255,255,255,0.02)', padding: '70px 24px' }}>
        <div style={{ fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.3em', color: '#8b5cf6', marginBottom: 14, textAlign: 'center' }}>
          FAQ
        </div>
        <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 30, textAlign: 'center' }}>Questions, answered</h2>
        <FAQ />
      </motion.section>

      <footer style={{ textAlign: 'center', padding: '50px 20px 40px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginBottom: 20 }}>
          <a href={X_LINK} target="_blank" rel="noreferrer" style={{ color: '#00d9ff', textDecoration: 'none', fontFamily: 'monospace', fontSize: 13 }}>X / Twitter</a>
          <a href={IG_LINK} target="_blank" rel="noreferrer" style={{ color: '#00d9ff', textDecoration: 'none', fontFamily: 'monospace', fontSize: 13 }}>Instagram</a>
        </div>
        <p style={{ fontSize: 11, color: '#666', maxWidth: 480, margin: '0 auto', lineHeight: 1.6 }}>
          {BRAND} vouchers are redeemable only at partner stores listed at checkout and are not legal tender or a means of payment outside our partner network.
        </p>
        <p style={{ fontSize: 11, color: '#4a5265', marginTop: 14 }}>© {new Date().getFullYear()} {BRAND}</p>
      </footer>
    </div>
  );
}
