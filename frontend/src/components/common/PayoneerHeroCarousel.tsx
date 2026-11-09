import React, { useState, useEffect } from 'react';
import { Button } from './Button';
import { AnimatedCounter } from './Motion';

interface PayoneerHeroCarouselProps {
  isAmharic?: boolean;
  onSimulateClick?: () => void;
}

export const PayoneerHeroCarousel: React.FC<PayoneerHeroCarouselProps> = ({
  isAmharic = false,
  onSimulateClick,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  // Auto-rotate every 4.2 seconds unless hovered
  useEffect(() => {
    if (isHovered) return;
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % 4);
    }, 4200);
    return () => clearInterval(interval);
  }, [isHovered]);

  const cards = [
    // Card 0: Student Fee Checkout
    {
      id: 0,
      title: isAmharic ? 'የተማሪ ክፍያ ቼክአውት' : 'Student Fee Checkout',
      subtitle: isAmharic
        ? 'የወር የትምህርት እና የሰርቪስ ክፍያን በቅጽበት ይክፈሉ'
        : 'Accept tuition & transport seamlessly across Ethiopia',
      content: (
        <div className="space-y-4 pt-1">
          <div className="bg-[#F8FAFC] border border-[#E1E7EC] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#606067] font-semibold uppercase tracking-wider text-[11px]">
                {isAmharic ? 'የትምህርት ቤት ደረሰኝ ማጠቃለያ' : 'ORDER SUMMARY'}
              </span>
              <span className="font-bold text-[#059669] text-[11px] bg-[#E8FBF2] px-2 py-0.5 rounded-full">
                {isAmharic ? '2017 ዓ.ም ንቁ' : '2017 E.C. Active'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-[#15151B] text-sm">Abebe Kebede</p>
                <p className="text-xs text-[#606067]">Grade 8 Tuition & Bus (Zone A)</p>
              </div>
              <p className="text-lg font-bold text-[#15151B] fintech-num">
                ETB 1,200.00
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] text-[#606067] uppercase font-bold tracking-wider">
              {isAmharic ? 'የሚደገፉ የክፍያ መንገዶች' : 'Accepted payment methods'}
            </p>
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="p-2 rounded-xl bg-white border border-[#0072BC]/40 shadow-xs flex flex-col items-center justify-center">
                <span className="font-bold text-[#0072BC] text-xs">telebirr</span>
                <span className="text-[9px] text-[#606067] mt-0.5">Instant</span>
              </div>
              <div className="p-2 rounded-xl bg-white border border-[#6C2D82]/40 shadow-xs flex flex-col items-center justify-center">
                <span className="font-bold text-[#6C2D82] text-xs">CBE Birr</span>
                <span className="text-[9px] text-[#606067] mt-0.5">Direct</span>
              </div>
              <div className="p-2 rounded-xl bg-white border border-[#E1E7EC] shadow-xs flex flex-col items-center justify-center">
                <span className="font-bold text-[#15151B] text-xs">Bank Slip</span>
                <span className="text-[9px] text-[#606067] mt-0.5">Verified</span>
              </div>
              <div className="p-2 rounded-xl bg-white border border-[#E1E7EC] shadow-xs flex flex-col items-center justify-center">
                <span className="font-bold text-[#059669] text-xs">Cash Desk</span>
                <span className="text-[9px] text-[#606067] mt-0.5">10s Rec</span>
              </div>
            </div>
          </div>

          <Button
            variant="orange"
            size="md"
            onClick={onSimulateClick}
            className="w-full justify-center font-bold text-sm shadow-md rounded-full mt-2"
          >
            {isAmharic ? 'ክፍያውን ፈጽም →' : 'Proceed to Payment →'}
          </Button>
        </div>
      ),
    },

    // Card 1: Telebirr Instant Settlement
    {
      id: 1,
      title: isAmharic ? 'የቴሌብር ቅጽበታዊ ማመሳከሪያ' : 'Telebirr Instant Settlement',
      subtitle: isAmharic
        ? 'ክሪፕቶግራፊክ ዌብሁክ በ38 ሚሊሰከንድ ውስጥ ሂሳቡን ያመሳክራል'
        : 'Instant webhook clearance in 38ms with zero double-crediting',
      content: (
        <div className="space-y-4 pt-1">
          <div className="bg-[#EBF5FB] border border-[#0072BC]/30 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="w-8 h-8 rounded-xl bg-[#0072BC] text-white flex items-center justify-center text-xs font-bold shadow-xs">
                tb
              </span>
              <span className="text-xs font-bold text-[#0072BC] bg-white px-2.5 py-1 rounded-full border border-[#0072BC]/20">
                Webhook Verified
              </span>
            </div>
            <div>
              <p className="text-xs text-[#606067]">Transaction TB-88349210</p>
              <p className="text-2xl font-bold text-[#0072BC] fintech-num mt-0.5">
                ETB 1,200.00
              </p>
              <p className="text-xs text-[#059669] font-medium mt-1 flex items-center gap-1">
                <span>✓ Reconciled to General Ledger</span>
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-[#E1E7EC]">
              <span className="text-[#606067]">Payer</span>
              <span className="font-bold text-[#15151B]">Sara Tadesse (+251 911 *** 003)</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#E1E7EC]">
              <span className="text-[#606067]">Idempotency Lock</span>
              <span className="font-mono text-[#059669] font-bold">SHA-256 Acquired</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#606067]">Settlement Time</span>
              <span className="font-bold text-[#15151B]">38 milliseconds</span>
            </div>
          </div>
        </div>
      ),
    },

    // Card 2: Africa's Talking SMS Dispatcher
    {
      id: 2,
      title: isAmharic ? 'የአጭር ጽሑፍ ደረሰኝ (SMS)' : 'Automated Parent SMS Alerts',
      subtitle: isAmharic
        ? 'ክፍያው እንደተጠናቀቀ ወዲያውኑ ለወላጅ ስልክ ይላካል'
        : "Automated SMS receipts dispatched directly via Africa's Talking",
      content: (
        <div className="space-y-4 pt-1">
          <div className="bg-[#FFFBEB] border border-[#F59E0B]/30 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#D97706] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D97706] animate-pulse"></span>
                SMS Dispatch Gateway
              </span>
              <span className="text-[11px] text-[#059669] font-bold bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                Delivered 99.8%
              </span>
            </div>

            <div className="bg-white p-3 rounded-xl border border-amber-200/80 shadow-xs space-y-1">
              <p className="text-[11px] text-[#878787] font-mono">From: SchoolPay-ETH</p>
              <p className="text-xs text-[#15151B] font-medium leading-relaxed">
                "Payment received: ETB 1,200.00 for Abebe Kebede (Grade 8 Tuition). Official Receipt #SP-2017-004812. Thank you for paying on time!"
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-[#E1E7EC]">
              <span className="text-[#606067]">Recipient Phone</span>
              <span className="font-bold text-[#15151B]">+251 911 000 003</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#E1E7EC]">
              <span className="text-[#606067]">Carrier Route</span>
              <span className="font-bold text-[#15151B]">Ethio Telecom Direct Trunk</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#606067]">Delivery Latency</span>
              <span className="font-bold text-[#059669]">1.1 seconds</span>
            </div>
          </div>
        </div>
      ),
    },

    // Card 3: Executive Collection Intelligence
    {
      id: 3,
      title: isAmharic ? 'የትምህርት ቤት የገንዘብ ቁጥጥር' : 'Executive Collection Hub',
      subtitle: isAmharic
        ? 'የ12 ወራት የኢትዮጵያ የትምህርት ዘመን ካላንደር የሂሳብ ሪፖርት'
        : 'Real-time Ethiopian calendar collection tracking & audit trails',
      content: (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#F3F2F9] rounded-2xl p-3.5 border border-[#E1E7EC]">
              <p className="text-[11px] text-[#606067] uppercase font-semibold">Total Collected</p>
              <p className="text-lg font-bold text-[#15151B] fintech-num mt-1">
                <AnimatedCounter value={1482500} prefix="ETB " decimals={2} />
              </p>
              <p className="text-[10px] text-[#059669] mt-1 font-semibold">↑ 24.6% vs last term</p>
            </div>
            <div className="bg-[#F3F2F9] rounded-2xl p-3.5 border border-[#E1E7EC]">
              <p className="text-[11px] text-[#606067] uppercase font-semibold">On-Time Rate</p>
              <p className="text-lg font-bold text-[#059669] fintech-num mt-1">
                <AnimatedCounter value={94.2} suffix="%" decimals={1} />
              </p>
              <div className="w-full bg-[#E1E7EC] rounded-full h-1.5 mt-2 overflow-hidden">
                <div className="bg-[#20DC86] h-1.5 rounded-full w-[94.2%]"></div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-1 text-xs">
            <div>
              <div className="flex justify-between text-[#606067] font-semibold mb-1">
                <span>Grade 1 – 4 Tuition (Primary)</span>
                <span className="text-[#15151B] font-bold fintech-num">98% Paid</span>
              </div>
              <div className="w-full bg-[#E1E7EC] rounded-full h-2 overflow-hidden">
                <div className="bg-gradient-to-r from-[#46319B] to-[#20DC86] h-2 rounded-full w-[98%]"></div>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[#606067] font-semibold mb-1">
                <span>Grade 5 – 8 Tuition (Middle)</span>
                <span className="text-[#15151B] font-bold fintech-num">92% Paid</span>
              </div>
              <div className="w-full bg-[#E1E7EC] rounded-full h-2 overflow-hidden">
                <div className="bg-gradient-to-r from-[#46319B] to-[#FF4800] h-2 rounded-full w-[92%]"></div>
              </div>
            </div>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div
      className="relative w-full max-w-lg mx-auto flex flex-col items-center justify-center py-6 select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* 3D Halo Ribbon Background (Exact Payoneer Hero Halo Loop) */}
      <div className="absolute -inset-10 sm:-inset-16 flex items-center justify-center pointer-events-none z-0 overflow-visible opacity-90">
        <img
          src="/images/hero-halo.png"
          alt=""
          aria-hidden="true"
          className="w-[620px] sm:w-[740px] max-w-none h-auto object-contain animate-pulse-slow pointer-events-none transition-transform duration-1000 ease-out"
          style={{
            transform: `rotate(${activeIndex * 12 - 6}deg) scale(1.04)`,
          }}
        />
      </div>

      {/* Orbiting Cards Container */}
      <div className="relative w-full h-[400px] sm:h-[420px] flex items-center justify-center z-10">
        {cards.map((card, idx) => {
          // Calculate distance from active card
          let offset = idx - activeIndex;
          if (offset < -1) offset += cards.length;
          if (offset > 2) offset -= cards.length;

          // Determine position kinematics
          const isActive = offset === 0;
          const isLeft = offset === -1 || (activeIndex === 0 && idx === cards.length - 1);
          const isRight = offset === 1 || (activeIndex === cards.length - 1 && idx === 0);

          let transformStyle = '';
          let opacityStyle = 0;
          let zIndexStyle = 1;

          if (isActive) {
            transformStyle = 'translate3d(0, 0, 0) scale(1)';
            opacityStyle = 1;
            zIndexStyle = 30;
          } else if (isLeft) {
            transformStyle = 'translate3d(-100px, 12px, -80px) scale(0.88)';
            opacityStyle = 0.42;
            zIndexStyle = 10;
          } else if (isRight) {
            transformStyle = 'translate3d(100px, 12px, -80px) scale(0.88)';
            opacityStyle = 0.42;
            zIndexStyle = 10;
          } else {
            transformStyle = 'translate3d(0, 40px, -160px) scale(0.7)';
            opacityStyle = 0;
            zIndexStyle = 0;
          }

          return (
            <div
              key={card.id}
              onClick={() => {
                if (!isActive) setActiveIndex(idx);
              }}
              style={{
                transform: transformStyle,
                opacity: opacityStyle,
                zIndex: zIndexStyle,
                transition: 'opacity 300ms cubic-bezier(0.23, 1, 0.32, 1), transform 300ms cubic-bezier(0.23, 1, 0.32, 1)',
              }}
              className={`absolute top-0 w-full max-w-[360px] sm:max-w-[384px] bg-white rounded-3xl p-6 border border-[#E1E7EC] shadow-[0_16px_48px_rgba(21,21,27,0.12)] space-y-4 motion-reduce:transform-none ${
                !isActive ? 'cursor-pointer hover:opacity-60' : ''
              }`}
            >
              {/* Card Header matching Payoneer */}
              <div className="flex items-center justify-between border-b border-[#E1E7EC] pb-3">
                <div className="pr-3">
                  <h3 className="text-base font-bold text-[#15151B] tracking-tight leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-xs text-[#606067] mt-0.5 line-clamp-1">
                    {card.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex((prev) => (prev + 1) % cards.length);
                  }}
                  className="w-8 h-8 rounded-full border border-[#E1E7EC] hover:border-[#46319B] hover:bg-[#F3F2F9] text-[#15151B] hover:text-[#46319B] flex items-center justify-center shrink-0 transition-[background-color,border-color,color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none"
                  aria-label="Next use case"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="7" y1="17" x2="17" y2="7" />
                    <polyline points="7 7 17 7 17 17" />
                  </svg>
                </button>
              </div>

              {/* Dynamic Content Body */}
              {card.content}
            </div>
          );
        })}
      </div>

      {/* Navigation Dot Indicators */}
      <div className="flex items-center gap-2 mt-4 z-20">
        {cards.map((c, i) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActiveIndex(i)}
            aria-label={`Jump to card ${i + 1}`}
            className={`transition-[width,background-color] duration-150 ease-out rounded-full ${
              activeIndex === i
                ? 'w-6 h-2 bg-[#46319B]'
                : 'w-2 h-2 bg-slate-300 hover:bg-slate-400'
            }`}
          />
        ))}
      </div>
    </div>
  );
};
