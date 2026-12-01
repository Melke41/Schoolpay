import React, { useState, useEffect } from 'react';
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
    // Card 0: Student Fee Checkout (Rich Payoneer bl-hero-v2-card layout)
    {
      id: 0,
      title: isAmharic ? 'የተማሪ ክፍያ ቼክአውት' : 'Student Fee Checkout',
      subtitle: isAmharic
        ? 'ለኢትዮጵያ ትምህርት ቤቶች ፈጣን የትምህርት እና ሰርቪስ ክፍያ'
        : 'Instant tuition & bus settlement for Ethiopian schools',
      content: (
        <div className="space-y-4 pt-2">
          <div className="bg-white border border-[#E1E7EC] rounded-[14px] p-5 text-center space-y-1.5 shadow-xs">
            <p className="font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] text-[18px] md:text-[16px]">
              Abebe Kebede
            </p>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
              {isAmharic ? '8ኛ ክፍል ትምህርት እና ሰርቪስ' : 'Grade 8 tuition & bus'}
            </p>
            <p className="text-3xl font-bold text-[#15151B] fintech-num pt-1">
              ETB 1,200.00
            </p>
          </div>

          <button
            type="button"
            onClick={onSimulateClick}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#C2410C] hover:bg-[#9A2B00] text-white font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[18px] md:text-[16px] py-3.5 px-5 rounded-full shadow-md transition-colors duration-200"
          >
            {isAmharic ? 'ክፍያውን ፈጽም →' : 'Proceed to payment →'}
          </button>
        </div>
      ),
    },

    // Card 1: Telebirr Instant Settlement
    {
      id: 1,
      title: isAmharic ? 'የቴሌብር ቅጽበታዊ ማመሳከሪያ' : 'Telebirr Instant Settlement',
      subtitle: isAmharic
        ? 'ቀጥታ የሞባይል ዋሌት ክፍያ ማረጋገጫ'
        : 'Direct mobile wallet webhook verification',
      content: (
        <div className="space-y-3 pt-1">
          <div className="bg-white border border-[#E1E7EC] rounded-[14px] p-4 space-y-2 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[18px] md:text-[16px] font-bold text-[#46319B]">
                TB-88349210
              </span>
              <span className="text-[18px] md:text-[16px] font-bold text-[#46319B] bg-[#F3F2F9] px-3 py-0.5 rounded-full border border-[#46319B]/20">
                Verified
              </span>
            </div>
            <p className="text-2xl font-bold text-[#15151B] fintech-num">
              ETB 1,200.00
            </p>
          </div>

          <div className="bg-white border border-[#E1E7EC] rounded-[14px] px-4 py-2 space-y-1.5 text-[18px] md:text-[16px]">
            <div className="flex justify-between py-1 border-b border-[#E1E7EC]">
              <span className="text-[#4B4B53]">Payer</span>
              <span className="font-bold text-[#15151B]">Sara Tadesse</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#4B4B53]">Settlement</span>
              <span className="font-bold text-[#46319B]">38ms Instant</span>
            </div>
          </div>
        </div>
      ),
    },

    // Card 2: Automated Parent SMS Alerts
    {
      id: 2,
      title: isAmharic ? 'የአጭር ጽሑፍ ደረሰኝ (SMS)' : 'Automated Parent SMS Alerts',
      subtitle: isAmharic
        ? 'በእያንዳንዱ ክፍያ ወዲያውኑ የሚላክ የSMS ማረጋገጫ'
        : 'Instant bilingual confirmation on every payment',
      content: (
        <div className="space-y-3 pt-1">
          <div className="bg-white border border-[#E1E7EC] rounded-[14px] p-4 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[18px] md:text-[16px] font-bold text-[#9A3412] bg-[#FFF0EB] px-3 py-0.5 rounded-full">
                SMS Receipt
              </span>
              <span className="text-[18px] md:text-[16px] text-[#46319B] font-bold">
                99.8% Delivered
              </span>
            </div>
            <p className="text-[18px] md:text-[16px] text-[#15151B] bg-[#F4F6F8] p-3 rounded-xl border border-[#E1E7EC] leading-snug">
              Payment received: ETB 1,200.00 for Abebe Kebede. Receipt #SP-004812.
            </p>
          </div>

          <div className="bg-white border border-[#E1E7EC] rounded-[14px] px-4 py-2.5 flex justify-between text-[18px] md:text-[16px]">
            <span className="text-[#4B4B53]">Delivery Latency</span>
            <span className="font-bold text-[#46319B]">1.1 seconds</span>
          </div>
        </div>
      ),
    },

    // Card 3: Executive Collection Hub
    {
      id: 3,
      title: isAmharic ? 'የትምህርት ቤት የገንዘብ ቁጥጥር' : 'Executive Collection Hub',
      subtitle: isAmharic
        ? 'የሁሉም ክፍሎች የክፍያ ፍሰት በቀጥታ'
        : 'Real-time multi-grade tuition intelligence',
      content: (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-[14px] p-3.5 border border-[#E1E7EC] shadow-xs">
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] font-semibold">Collected</p>
              <p className="text-xl font-bold text-[#15151B] fintech-num mt-1">
                <AnimatedCounter value={1482500} prefix="ETB " decimals={0} />
              </p>
            </div>
            <div className="bg-white rounded-[14px] p-3.5 border border-[#E1E7EC] shadow-xs">
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] font-semibold">On-Time</p>
              <p className="text-xl font-bold text-[#46319B] fintech-num mt-1">
                <AnimatedCounter value={94.2} suffix="%" decimals={1} />
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E1E7EC] rounded-[14px] px-4 py-2 space-y-1.5 text-[18px] md:text-[16px]">
            <div className="flex justify-between py-1 border-b border-[#E1E7EC]">
              <span className="text-[#4B4B53] font-medium">Grade 1 – 4</span>
              <span className="text-[#46319B] font-bold fintech-num">98%</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#4B4B53] font-medium">Grade 5 – 8</span>
              <span className="text-[#15151B] font-bold fintech-num">92%</span>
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
      {/* Soft Blurred Halo Ribbon Background (No Circular Wireframe Ring) */}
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
      <div className="relative w-full h-[430px] sm:h-[460px] flex items-center justify-center z-10">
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
            transformStyle = 'translate3d(-135px, 16px, -80px) scale(0.88)';
            opacityStyle = 0.42;
            zIndexStyle = 10;
          } else if (isRight) {
            transformStyle = 'translate3d(135px, 16px, -80px) scale(0.88)';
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
                transition: 'transform 1.5s cubic-bezier(0.45, 0, 0.25, 1), opacity 1.5s cubic-bezier(0.45, 0, 0.25, 1)',
              }}
              className={`absolute top-0 w-full max-w-[290px] sm:max-w-[310px] min-h-[400px] sm:min-h-[430px] flex flex-col justify-between bg-gradient-to-br from-[#FFFFFF] via-[#F3F2F9] to-[#EDE9FE] rounded-[16px] p-6 border border-[#E1E7EC] shadow-[8px_5px_18px_0px_rgba(21,21,27,0.18)] space-y-4 motion-reduce:transition-none motion-reduce:transform-none ${
                !isActive ? 'cursor-pointer hover:opacity-60' : ''
              }`}
            >
              {/* Card Header matching Payoneer bl-hero-v2-card */}
              <div className="flex items-start justify-between border-b border-[#E1E7EC] pb-3.5 gap-3">
                <div className="min-w-0">
                  <h3 className="text-xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] tracking-tight leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5 leading-snug">
                    {card.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex((prev) => (prev + 1) % cards.length);
                  }}
                  className="w-10 h-10 rounded-full bg-[#46319B] hover:bg-[#382580] text-white flex items-center justify-center shrink-0 transition-colors duration-200 shadow-xs"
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
                : 'w-2 h-2 bg-[#E1E7EC] hover:bg-[#4B4B53]'
            }`}
          />
        ))}
      </div>
    </div>
  );
};
